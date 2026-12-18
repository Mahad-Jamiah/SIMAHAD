import React, { useMemo, useState } from 'react';
import { CheckCircle2, Eye, GraduationCap, Search, XCircle } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { ConfirmDialog, Modal } from './UiPrimitives';
import { formatDateTimeWita } from '../lib/domainLogic';
import { formatCoachingDuration } from '../lib/alumniOutput';
import {
  formatForeignLanguages,
  formatHadithMemorization,
  formatQuranMemorization,
} from '../lib/studentCoachingHelpers';
import { isGraduationPending } from '../lib/graduationVerification';
import type { Student } from '../types/simahad';

/** Tab "Verifikasi Alumni" di menu Verifikasi Akun: setujui/tolak formulir kelulusan, satu per satu atau kolektif. */
export function GraduationVerificationPanel() {
  const { dataset, apiFetch, refreshState, pushToast } = useSimahad();
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [action, setAction] = useState<{ approve: boolean; ids: string[] } | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [detail, setDetail] = useState<Student | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [failures, setFailures] = useState<{ id: string; name: string; error: string }[]>([]);

  const pending = useMemo(() => {
    if (!dataset) return [];
    const q = search.trim().toLowerCase();
    return dataset.students
      .filter((s) => isGraduationPending(s))
      .filter((s) => !q || s.fullName.toLowerCase().includes(q) || s.nim.toLowerCase().includes(q))
      .sort((a, b) => (a.graduationSubmission!.submittedAt < b.graduationSubmission!.submittedAt ? -1 : 1));
  }, [dataset, search]);

  if (!dataset) return null;

  const visibleIds = pending.map((s) => s.id);
  const activeSelected = selectedIds.filter((id) => visibleIds.includes(id));
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  function toggle(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function placementOf(s: Student) {
    const floor = dataset!.floors.find((f) => f.id === s.floorId)?.name;
    const room = dataset!.rooms.find((r) => r.id === s.roomId)?.roomNumber;
    return [floor, room ? `Kamar ${room}` : ''].filter(Boolean).join(' · ') || '-';
  }

  async function handleResolve() {
    if (!action) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ succeeded: string[]; failed: { id: string; name: string; error: string }[] }>(
        '/api/admin/graduation-submissions/resolve',
        {
          method: 'POST',
          body: JSON.stringify({ studentIds: action.ids, approve: action.approve, note: rejectNote }),
        }
      );
      await refreshState();
      setSelectedIds(res.failed.map((f) => f.id));
      setFailures(res.failed);
      setAction(null);
      setRejectNote('');
      setDetail(null);
      const verb = action.approve ? 'disetujui menjadi Alumni' : 'ditolak (kembali mahasantri aktif)';
      if (res.failed.length === 0) pushToast('success', `${res.succeeded.length} formulir ${verb}.`);
      else pushToast('info', `${res.succeeded.length} formulir ${verb}, ${res.failed.length} gagal diproses.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses verifikasi alumni.');
    } finally {
      setSubmitting(false);
    }
  }

  const sub = detail?.graduationSubmission;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <GraduationCap className="w-4 h-4 text-[#005F99] shrink-0" />
          <div>
            <h2 className="text-sm font-bold text-[#093F69]">Formulir Kelulusan Menunggu Verifikasi ({pending.length})</h2>
            <p className="text-xs text-[#64748B]">
              Mahasantri baru berubah menjadi Alumni setelah formulirnya disetujui di sini. Tolak bila formulir terisi tidak sengaja.
            </p>
          </div>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama / NIM..."
            aria-label="Cari formulir alumni"
            className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
        </div>
      </div>

      {failures.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-[#B91C1C]">{failures.length} formulir belum dapat diproses:</p>
            <button type="button" onClick={() => setFailures([])} className="text-[11px] text-[#64748B]">
              Tutup
            </button>
          </div>
          <ul className="list-disc pl-5 text-[#7F1D1D]">
            {failures.map((f) => (
              <li key={f.id}>
                <strong>{f.name}</strong>: {f.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeSelected.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-sky-50 border border-sky-200 rounded-lg text-xs">
          <span className="font-semibold text-[#093F69]">{activeSelected.length} formulir dipilih</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setAction({ approve: true, ids: activeSelected })}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#1A9343] rounded-md hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Setujui Terpilih ({activeSelected.length})
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setAction({ approve: false, ids: activeSelected })}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#DC2626] rounded-md hover:bg-red-700 disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              Tolak Terpilih ({activeSelected.length})
            </button>
            <button type="button" onClick={() => setSelectedIds([])} className="px-2.5 py-1.5 text-[#64748B]">
              Batal Pilih
            </button>
          </div>
        </div>
      )}

      {pending.length === 0 ? (
        <p className="text-xs text-[#64748B] py-6 text-center border border-dashed border-slate-200 rounded-lg">
          {search ? 'Tidak ada formulir yang cocok dengan pencarian.' : 'Belum ada formulir kelulusan yang menunggu verifikasi.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#64748B]">
                <th className="py-2.5 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={() => setSelectedIds(allSelected ? [] : visibleIds)}
                    aria-label="Pilih semua formulir alumni"
                  />
                </th>
                <th className="py-2.5 px-3">Mahasantri</th>
                <th className="py-2.5 px-3">Angkatan &amp; Kamar</th>
                <th className="py-2.5 px-3">Lulus &amp; Masa Pembinaan</th>
                <th className="py-2.5 px-3">Dikirim</th>
                <th className="py-2.5 px-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pending.map((s) => {
                const g = s.graduationSubmission!;
                return (
                  <tr key={s.id} className={selectedIds.includes(s.id) ? 'bg-sky-50/60' : undefined}>
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(s.id)}
                        onChange={() => toggle(s.id)}
                        aria-label={`Pilih formulir ${s.fullName}`}
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-[#1E293B]">{s.fullName}</p>
                      <p className="text-[11px] text-[#64748B] font-mono">NIM {s.nim}</p>
                    </td>
                    <td className="py-2.5 px-3 text-[#475569]">
                      <p>Angkatan {s.cohort || '-'}</p>
                      <p className="text-[11px]">{placementOf(s)}</p>
                    </td>
                    <td className="py-2.5 px-3 text-[#475569]">
                      <p>Lulus {g.graduationYear}</p>
                      <p className="text-[11px]">{formatCoachingDuration(g.coachingDuration)}</p>
                    </td>
                    <td className="py-2.5 px-3 text-[#475569] tabular-nums">
                      <p>{formatDateTimeWita(g.submittedAt)}</p>
                      {g.lastEditedAt && <p className="text-[11px] text-amber-700">Diubah {formatDateTimeWita(g.lastEditedAt)}</p>}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetail(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#005F99] bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100"
                        >
                          <Eye className="w-3.5 h-3.5" /> Lihat
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setAction({ approve: true, ids: [s.id] })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-white bg-[#1A9343] rounded-md hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Setujui
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setAction({ approve: false, ids: [s.id] })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#B91C1C] bg-red-50 border border-red-200 rounded-md hover:bg-red-100 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Tolak
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(detail && sub)}
        title={detail ? `Formulir Kelulusan — ${detail.fullName}` : ''}
        subtitle={detail ? `NIM ${detail.nim} · Angkatan ${detail.cohort || '-'} · ${placementOf(detail)}` : undefined}
        onClose={() => setDetail(null)}
        maxWidth="max-w-2xl"
      >
        {detail && sub && (
          <div className="space-y-4 text-xs">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <dt className="text-[11px] text-[#64748B]">Tahun Lulus · Masa Pembinaan</dt>
                <dd className="font-semibold">{sub.graduationYear} · {formatCoachingDuration(sub.coachingDuration)}</dd>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <dt className="text-[11px] text-[#64748B]">Kontak Pasca-Lulus</dt>
                <dd className="font-semibold">{sub.postGradPhone || '-'} · {sub.postGradEmail || '-'}</dd>
              </div>
            </dl>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[#64748B]">
                  <th className="py-2 pr-3">Aspek</th>
                  <th className="py-2 pr-3">Saat Masuk</th>
                  <th className="py-2 pr-3">Saat Lulus</th>
                  <th className="py-2">Perubahan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2 pr-3 font-semibold">Hafalan Al-Qur’an</td>
                  <td className="py-2 pr-3">{formatQuranMemorization(sub.entryQuranCategory, sub.entryQuranCustom)}</td>
                  <td className="py-2 pr-3">{formatQuranMemorization(sub.exitQuranCategory, sub.exitQuranCustom)}</td>
                  <td className="py-2">{sub.quranDeltaLabel}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-semibold">Hafalan Hadits</td>
                  <td className="py-2 pr-3">{formatHadithMemorization(sub.entryHadithCategory, sub.entryHadithCustom)}</td>
                  <td className="py-2 pr-3">{formatHadithMemorization(sub.exitHadithCategory, sub.exitHadithCustom)}</td>
                  <td className="py-2">{sub.hadithDeltaLabel}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-semibold">Bahasa Asing</td>
                  <td className="py-2 pr-3">{formatForeignLanguages(sub.entryForeignLanguages, sub.entryForeignLanguageCustom)}</td>
                  <td className="py-2 pr-3">{formatForeignLanguages(sub.exitForeignLanguages, sub.exitForeignLanguageCustom)}</td>
                  <td className="py-2">{sub.languageDeltaLabel}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-semibold">Olahraga / Bakat</td>
                  <td className="py-2 pr-3">{sub.entrySportsInterest || '-'}</td>
                  <td className="py-2 pr-3">{sub.exitSportsInterest || '-'}</td>
                  <td className="py-2">-</td>
                </tr>
              </tbody>
            </table>
            {sub.achievementsSummary && (
              <p><strong>Prestasi:</strong> {sub.achievementsSummary}</p>
            )}
            {sub.reflectionNote && (
              <p><strong>Refleksi:</strong> {sub.reflectionNote}</p>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAction({ approve: false, ids: [detail.id] })}
                className="px-4 py-2 font-semibold text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg"
              >
                Tolak
              </button>
              <button
                type="button"
                onClick={() => setAction({ approve: true, ids: [detail.id] })}
                className="px-4 py-2 font-semibold text-white bg-[#1A9343] rounded-lg"
              >
                Setujui Jadi Alumni
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(action?.approve)}
        title={`Setujui ${action?.ids.length ?? 0} Formulir Kelulusan?`}
        message={`${action?.ids.length ?? 0} mahasantri akan resmi menjadi Alumni: akunnya berubah menjadi Akun Alumni, kamar asramanya dilepas, dan aktivitas kemahasantrian ditutup.`}
        confirmLabel={submitting ? 'Memproses...' : 'Ya, Setujui'}
        onConfirm={() => void handleResolve()}
        onCancel={() => {
          if (!submitting) setAction(null);
        }}
      />

      <Modal
        open={Boolean(action && !action.approve)}
        title={`Tolak ${action?.ids.length ?? 0} Formulir Kelulusan?`}
        subtitle="Isian formulir dibatalkan, akses formulir dikunci kembali, dan mahasantri tetap berstatus aktif."
        onClose={() => {
          if (!submitting) setAction(null);
        }}
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label htmlFor="grad-reject-note" className="block font-medium mb-1">
              Alasan (opsional, dikirim ke mahasantri)
            </label>
            <textarea
              id="grad-reject-note"
              rows={3}
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="mis. Masih dalam masa pembinaan."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAction(null)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleResolve()}
              className="px-4 py-2 font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-red-700 disabled:opacity-50"
            >
              {submitting ? 'Memproses...' : 'Ya, Tolak'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
