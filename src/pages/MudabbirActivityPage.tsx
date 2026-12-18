import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileText, MapPin, Plus, UserCheck, XCircle } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { LoadingSkeleton, Modal } from '../components/UiPrimitives';
import { formatDateTimeWita, formatYmdWita, formatClockRange } from '../lib/domainLogic';
import { witaDateYmd } from '../lib/activityWindow';
import {
  LEAVE_REASON_LABELS,
  MAX_REPORT_RANGE_DAYS,
  MUDABBIR_STATUS_LABELS,
  activityRequiresCheckIn,
  buildMudabbirActivityReport,
  isActivityForMudabbir,
  leaveApproverCategory,
  occurrenceWindow,
  summarizeMudabbirActivity,
  type MudabbirActivityStatus,
} from '../lib/mudabbirCheckIn';
import type { MudabbirLeaveReason, MudabbirLeaveRequest, UserAccount } from '../types/simahad';

const STATUS_STYLES: Record<MudabbirActivityStatus, string> = {
  HADIR: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  TERLAMBAT: 'bg-amber-50 text-[#92400E] border-amber-200',
  IZIN: 'bg-sky-50 text-[#005F99] border-sky-200',
  SAKIT: 'bg-sky-50 text-[#005F99] border-sky-200',
  IZIN_MENUNGGU: 'bg-slate-50 text-[#475569] border-slate-200',
  TIDAK_HADIR: 'bg-red-50 text-red-700 border-red-200',
  BERLANGSUNG: 'bg-slate-50 text-[#475569] border-slate-200',
};

function StatusPill({ status }: { status: MudabbirActivityStatus }) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${STATUS_STYLES[status]}`}>
      {MUDABBIR_STATUS_LABELS[status]}
    </span>
  );
}

function shiftYmd(ymd: string, days: number): string {
  return new Date(Date.parse(`${ymd}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Lampiran tidak dapat dibaca.'));
    reader.readAsDataURL(file);
  });
}

export default function MudabbirActivityPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const today = witaDateYmd();
  const [fromDate, setFromDate] = useState(() => shiftYmd(witaDateYmd(), -6));
  const [toDate, setToDate] = useState(today);
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'PUTRA' | 'PUTRI'>('ALL');
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'REKAP' | 'RINCIAN'>('REKAP');

  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    activityId: '',
    occurrenceDate: today,
    reasonType: 'SAKIT' as MudabbirLeaveReason,
    reason: '',
    attachmentDataUrl: '',
    attachmentName: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<MudabbirLeaveRequest | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const isMudabbir = user?.role === 'MUDABBIR';
  const approverCategory =
    user?.role === 'PENGASUH' && (user.staffCategory === 'MUSYRIF' || user.staffCategory === 'MUSYRIFAH') ? user.staffCategory : null;
  const lockedGender: 'PUTRA' | 'PUTRI' | null =
    approverCategory === 'MUSYRIF' ? 'PUTRA' : approverCategory === 'MUSYRIFAH' ? 'PUTRI' : null;

  const nowMs = Date.now();
  const rangeDays = Math.round((Date.parse(`${toDate}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`)) / 86400000) + 1;
  const rangeValid = /^\d{4}-\d{2}-\d{2}$/.test(fromDate) && /^\d{4}-\d{2}-\d{2}$/.test(toDate) && rangeDays >= 1 && rangeDays <= MAX_REPORT_RANGE_DAYS;

  const rows = useMemo(() => {
    if (!dataset || !user || !rangeValid) return [];
    const users = dataset.users.filter((u: UserAccount) => (isMudabbir ? u.id === user.id : true));
    return buildMudabbirActivityReport(
      {
        activities: dataset.activities,
        users,
        floors: dataset.floors,
        mudabbirCheckIns: dataset.mudabbirCheckIns ?? [],
        mudabbirLeaveRequests: dataset.mudabbirLeaveRequests ?? [],
      },
      fromDate,
      toDate,
      nowMs
    );
    // nowMs berubah tiap render; laporan cukup dihitung ulang saat data/rentang berubah
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataset, user, isMudabbir, fromDate, toDate, rangeValid]);

  if (loading || !dataset || !user) return <LoadingSkeleton />;

  const floorName = (id?: string) => dataset.floors.find((f) => f.id === id)?.name ?? '-';
  const effectiveGender = lockedGender ?? genderFilter;
  const q = search.trim().toLowerCase();
  const filteredRows = rows.filter(
    (r) => (effectiveGender === 'ALL' || r.gender === effectiveGender) && (!q || r.userName.toLowerCase().includes(q))
  );
  const summary = summarizeMudabbirActivity(filteredRows);

  const leaves = dataset.mudabbirLeaveRequests ?? [];
  const pendingForMe = approverCategory
    ? leaves.filter((l) => l.status === 'MENUNGGU' && leaveApproverCategory(l.gender) === approverCategory)
    : [];
  const myLeaves = isMudabbir ? leaves.filter((l) => l.userId === user.id) : [];
  const myCheckInActivities = isMudabbir
    ? dataset.activities.filter((a) => activityRequiresCheckIn(a) && a.status !== 'DIBATALKAN' && isActivityForMudabbir(a, user, dataset.floors))
    : [];

  async function handleSubmitLeave(e: React.FormEvent) {
    e.preventDefault();
    const activity = myCheckInActivities.find((a) => a.id === leaveForm.activityId);
    if (!activity) {
      pushToast('error', 'Pilih kegiatan terlebih dahulu.');
      return;
    }
    if (!occurrenceWindow(activity, leaveForm.occurrenceDate)) {
      pushToast('error', 'Kegiatan tersebut tidak dijadwalkan pada tanggal yang dipilih.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/mudabbir/leaves', { method: 'POST', body: JSON.stringify(leaveForm) });
      await refreshState();
      setLeaveOpen(false);
      pushToast('success', 'Izin diajukan dan menunggu keputusan Musyrif/Musyrifah.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengajukan izin.');
    } finally {
      setSubmitting(false);
    }
  }

  async function resolveLeave(leave: MudabbirLeaveRequest, approve: boolean, note = '') {
    try {
      await apiFetch(`/api/mudabbir/leaves/${leave.id}/resolve`, { method: 'POST', body: JSON.stringify({ approve, note }) });
      await refreshState();
      setRejectTarget(null);
      setRejectNote('');
      pushToast('success', `Izin ${leave.userName} ${approve ? 'disetujui' : 'ditolak'}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses izin.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#1E293B] flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#0075BA]" />
            Keaktifan Mudabbir/Mudabbirah
          </h1>
          <p className="text-xs text-[#64748B]">
            Kehadiran Mudabbir/Mudabbirah berdasarkan ceklok di lokasi kegiatan yang mewajibkan ceklok, beserta izin yang diajukan.
          </p>
        </div>
        {isMudabbir && (
          <button
            type="button"
            onClick={() => {
              setLeaveForm({
                activityId: myCheckInActivities[0]?.id ?? '',
                occurrenceDate: today,
                reasonType: 'SAKIT',
                reason: '',
                attachmentDataUrl: '',
                attachmentName: '',
              });
              setLeaveOpen(true);
            }}
            disabled={myCheckInActivities.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajukan Izin Tidak Hadir
          </button>
        )}
      </div>

      {approverCategory && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3" aria-label="Izin menunggu persetujuan">
          <h2 className="text-sm font-bold text-[#1E293B]">
            Izin {approverCategory === 'MUSYRIF' ? 'Mudabbir' : 'Mudabbirah'} Menunggu Persetujuan ({pendingForMe.length})
          </h2>
          {pendingForMe.length === 0 ? (
            <p className="text-xs text-[#64748B]">Tidak ada pengajuan izin yang menunggu.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {pendingForMe.map((l) => (
                <li key={l.id} className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="text-xs space-y-0.5 min-w-0">
                    <p className="text-sm font-semibold text-[#1E293B]">
                      {l.userName} <span className="font-normal text-[#64748B]">· {floorName(l.floorId)}</span>
                    </p>
                    <p className="text-[#475569]">
                      {l.activityTitle} · {formatYmdWita(l.occurrenceDate)} · <strong>{LEAVE_REASON_LABELS[l.reasonType]}</strong>
                    </p>
                    <p className="text-[#64748B]">{l.reason}</p>
                    {l.attachmentDataUrl && (
                      <a
                        href={l.attachmentDataUrl}
                        download={l.attachmentName || 'lampiran-izin'}
                        className="inline-flex items-center gap-1 text-[#0075BA] underline"
                      >
                        <FileText className="w-3 h-3" />
                        {l.attachmentName || 'Lampiran'}
                      </a>
                    )}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void resolveLeave(l, true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Setujui
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectTarget(l);
                        setRejectNote('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 bg-white border border-red-300 rounded-lg hover:bg-red-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Tolak
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {isMudabbir && myLeaves.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3" aria-label="Riwayat izin saya">
          <h2 className="text-sm font-bold text-[#1E293B]">Riwayat Izin Saya</h2>
          <ul className="divide-y divide-slate-100 text-xs">
            {myLeaves.slice(0, 20).map((l) => (
              <li key={l.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-[#1E293B]">
                    {l.activityTitle} · {formatYmdWita(l.occurrenceDate)}
                  </p>
                  <p className="text-[#64748B]">
                    {LEAVE_REASON_LABELS[l.reasonType]} — {l.reason}
                    {l.resolutionNote ? ` · Catatan: ${l.resolutionNote}` : ''}
                  </p>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                    l.status === 'DISETUJUI'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : l.status === 'DITOLAK'
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : 'bg-slate-50 text-[#475569] border-slate-200'
                  }`}
                >
                  {l.status === 'DISETUJUI' ? 'Disetujui' : l.status === 'DITOLAK' ? 'Ditolak' : 'Menunggu'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4" aria-label="Laporan keaktifan">
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label htmlFor="mk-from" className="block font-medium mb-1">
              Dari tanggal
            </label>
            <input id="mk-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label htmlFor="mk-to" className="block font-medium mb-1">
              Sampai tanggal
            </label>
            <input id="mk-to" type="date" value={toDate} max={today} onChange={(e) => setToDate(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          {!isMudabbir && !lockedGender && (
            <div>
              <label htmlFor="mk-gender" className="block font-medium mb-1">
                Asrama
              </label>
              <select
                id="mk-gender"
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value as typeof genderFilter)}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">Putra &amp; Putri</option>
                <option value="PUTRA">Mudabbir (Putra)</option>
                <option value="PUTRI">Mudabbirah (Putri)</option>
              </select>
            </div>
          )}
          {!isMudabbir && (
            <div className="flex-1 min-w-[160px]">
              <label htmlFor="mk-search" className="block font-medium mb-1">
                Cari nama
              </label>
              <input
                id="mk-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nama Mudabbir/Mudabbirah"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          )}
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(['REKAP', 'RINCIAN'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md ${view === v ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B]'}`}
              >
                {v === 'REKAP' ? 'Rekap per Mudabbir' : 'Rincian per Kegiatan'}
              </button>
            ))}
          </div>
        </div>

        {!rangeValid ? (
          <p role="alert" className="text-xs text-red-700">
            Rentang tanggal tidak valid (maksimal {MAX_REPORT_RANGE_DAYS} hari).
          </p>
        ) : filteredRows.length === 0 ? (
          <p className="text-xs text-[#64748B] py-6 text-center">
            Belum ada pertemuan kegiatan yang mewajibkan ceklok pada rentang ini. Titik ceklok diisi pada formulir Jadwal Kegiatan.
          </p>
        ) : view === 'REKAP' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead>
                <tr className="text-left text-[#64748B] border-b border-slate-200">
                  <th className="py-2 pr-3 font-semibold">Nama</th>
                  <th className="py-2 pr-3 font-semibold">Lantai</th>
                  <th className="py-2 pr-3 font-semibold text-right">Pertemuan</th>
                  <th className="py-2 pr-3 font-semibold text-right">Hadir</th>
                  <th className="py-2 pr-3 font-semibold text-right">Terlambat</th>
                  <th className="py-2 pr-3 font-semibold text-right">Izin/Sakit</th>
                  <th className="py-2 pr-3 font-semibold text-right">Tidak hadir</th>
                  <th className="py-2 font-semibold text-right">Kehadiran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.map((s) => (
                  <tr key={s.userId}>
                    <td className="py-2 pr-3 font-semibold text-[#1E293B]">{s.userName}</td>
                    <td className="py-2 pr-3 text-[#64748B]">{floorName(s.floorId)}</td>
                    <td className="py-2 pr-3 text-right">{s.total}</td>
                    <td className="py-2 pr-3 text-right">{s.hadir}</td>
                    <td className="py-2 pr-3 text-right">{s.terlambat}</td>
                    <td className="py-2 pr-3 text-right">
                      {s.izin + s.sakit}
                      {s.menunggu > 0 ? ` (+${s.menunggu} menunggu)` : ''}
                    </td>
                    <td className={`py-2 pr-3 text-right ${s.tidakHadir > 0 ? 'text-red-700 font-semibold' : ''}`}>{s.tidakHadir}</td>
                    <td className={`py-2 text-right font-bold ${s.attendanceRate < 75 ? 'text-red-700' : 'text-emerald-700'}`}>{s.attendanceRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-[#64748B]">
              Persentase kehadiran = (hadir + terlambat) ÷ pertemuan selesai di luar izin/sakit. Ceklok lebih dari 10 menit setelah kegiatan dimulai tercatat terlambat.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead>
                <tr className="text-left text-[#64748B] border-b border-slate-200">
                  <th className="py-2 pr-3 font-semibold">Tanggal</th>
                  <th className="py-2 pr-3 font-semibold">Kegiatan</th>
                  <th className="py-2 pr-3 font-semibold">Nama</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.slice(0, 500).map((r) => (
                  <tr key={`${r.userId}-${r.activityId}-${formatYmdWita(r.occurrenceDate)}`}>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {formatYmdWita(r.occurrenceDate)}
                      <span className="block text-[11px] text-[#64748B]">
                        {formatClockRange(r.startTime, r.endTime)}
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      {r.activityTitle}
                      <span className="block text-[11px] text-[#64748B] flex items-center gap-0.5">
                        <MapPin className="w-3 h-3" />
                        {r.location}
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      {r.userName}
                      <span className="block text-[11px] text-[#64748B]">{floorName(r.floorId)}</span>
                    </td>
                    <td className="py-2 pr-3">
                      <StatusPill status={r.status} />
                    </td>
                    <td className="py-2 text-[#475569]">
                      {r.checkIn
                        ? `Ceklok ${formatDateTimeWita(r.checkIn.checkedInAt)} · ${r.checkIn.distanceM} m dari lokasi`
                        : r.leave
                          ? `${LEAVE_REASON_LABELS[r.leave.reasonType]}: ${r.leave.reason}${r.leave.resolvedByName ? ` (diputuskan ${r.leave.resolvedByName})` : ''}`
                          : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredRows.length > 500 && (
              <p className="mt-2 text-[11px] text-[#64748B]">Menampilkan 500 dari {filteredRows.length} baris. Persempit rentang tanggal untuk melihat semuanya.</p>
            )}
          </div>
        )}
      </section>

      <Modal open={leaveOpen} title="Ajukan Izin Tidak Hadir" onClose={() => !submitting && setLeaveOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleSubmitLeave} className="space-y-4 text-xs">
          <div>
            <label htmlFor="lv-activity" className="block font-medium mb-1">
              Kegiatan
            </label>
            <select
              id="lv-activity"
              required
              value={leaveForm.activityId}
              onChange={(e) => setLeaveForm({ ...leaveForm, activityId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {myCheckInActivities.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({formatClockRange(a.startTime, a.endTime)} WITA)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="lv-date" className="block font-medium mb-1">
              Tanggal kegiatan
            </label>
            <input
              id="lv-date"
              type="date"
              required
              min={shiftYmd(today, -1)}
              value={leaveForm.occurrenceDate}
              onChange={(e) => setLeaveForm({ ...leaveForm, occurrenceDate: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
            <p className="mt-1 text-[11px] text-[#64748B]">Izin dapat diajukan sampai kegiatan pada tanggal itu selesai.</p>
          </div>
          <div>
            <label htmlFor="lv-type" className="block font-medium mb-1">
              Alasan
            </label>
            <select
              id="lv-type"
              value={leaveForm.reasonType}
              onChange={(e) => setLeaveForm({ ...leaveForm, reasonType: e.target.value as MudabbirLeaveReason })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {(Object.keys(LEAVE_REASON_LABELS) as MudabbirLeaveReason[]).map((k) => (
                <option key={k} value={k}>
                  {LEAVE_REASON_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="lv-reason" className="block font-medium mb-1">
              Keterangan
            </label>
            <textarea
              id="lv-reason"
              required
              minLength={5}
              maxLength={400}
              rows={3}
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="lv-file" className="block font-medium mb-1">
              Lampiran (opsional, gambar atau PDF maks. 1 MB)
            </label>
            <input
              id="lv-file"
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) {
                  setLeaveForm((f) => ({ ...f, attachmentDataUrl: '', attachmentName: '' }));
                  return;
                }
                if (file.size > 1_000_000) {
                  pushToast('error', 'Ukuran lampiran maksimal 1 MB.');
                  e.target.value = '';
                  return;
                }
                try {
                  const dataUrl = await readFileAsDataUrl(file);
                  setLeaveForm((f) => ({ ...f, attachmentDataUrl: dataUrl, attachmentName: file.name }));
                } catch (err) {
                  pushToast('error', err instanceof Error ? err.message : 'Lampiran tidak dapat dibaca.');
                }
              }}
              className="w-full text-xs"
            />
          </div>
          <p className="text-[11px] text-[#64748B]">
            Izin diputuskan oleh {user.gender === 'PUTRI' ? 'Musyrifah' : 'Musyrif'}. Pertemuan yang diizinkan tidak dihitung sebagai ketidakhadiran.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setLeaveOpen(false)} disabled={submitting} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg disabled:opacity-50">
              {submitting ? 'Mengirim…' : 'Ajukan Izin'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={rejectTarget !== null} title="Tolak Izin" onClose={() => setRejectTarget(null)} maxWidth="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (rejectTarget) void resolveLeave(rejectTarget, false, rejectNote);
          }}
          className="space-y-4 text-xs"
        >
          <p>
            Izin <strong>{rejectTarget?.userName}</strong> untuk {rejectTarget?.activityTitle} ({rejectTarget?.occurrenceDate}).
          </p>
          <div>
            <label htmlFor="rj-note" className="block font-medium mb-1">
              Alasan penolakan
            </label>
            <textarea
              id="rj-note"
              required
              minLength={3}
              maxLength={300}
              rows={3}
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectTarget(null)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 font-semibold text-white bg-red-600 rounded-lg">
              Tolak Izin
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
