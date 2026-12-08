import React, { useState } from 'react';
import { Check, Download, FileCheck2, FileSignature, MessageCircle, Paperclip, Plus, Send, Trash2, Upload, X } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { EmptyState, LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { formatDateTimeWita } from '../lib/domainLogic';
import { isSafeAttachmentPreviewUrl, validatePermissionAttachment } from '../lib/featureHelpers';
import {
  allowedPermitActions,
  eligiblePermitReviewers,
  PERMISSION_STATUS_LABELS,
  permissionStatusLabel,
  requiresPermitLetter,
  signerTitleFor,
  type PermitAction,
} from '../lib/letterAdministration';
import { buildPermitLetterDoc, downloadLetterPdf } from '../lib/letterDocument';
import { LetterDocumentView } from '../components/LetterDocumentView';
import { SignatureModePicker } from '../components/SignatureModePicker';
import { WhatsAppNotifyModal } from '../components/WhatsAppNotifyModal';
import { lastPermitWaEvent, type PermitWaPlan } from '../lib/whatsapp';
import type { PermissionRequest, SignatureMode } from '../types/simahad';

const PERMISSION_TYPES = [
  'Izin Keluar Asrama',
  'Izin Menginap di Luar Asrama',
  'Izin Pulang',
  'Izin Tidak Mengikuti Kegiatan',
  'Izin Sakit',
  'Izin Kepentingan Akademik',
  'Izin Keluarga',
  'Izin Lainnya',
];

export default function PermissionsPage({ embedded = false }: { embedded?: boolean }) {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [detailPerm, setDetailPerm] = useState<PermissionRequest | null>(null);
  const [actionNote, setActionNote] = useState('');
  const [signatureMode, setSignatureMode] = useState<SignatureMode>('QR');
  const [letterPerm, setLetterPerm] = useState<PermissionRequest | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [waState, setWaState] = useState<{ perm: PermissionRequest; plan: PermitWaPlan } | null>(null);

  const nowLocal = new Date().toISOString().slice(0, 16);
  const laterLocal = new Date(Date.now() + 4 * 3600000).toISOString().slice(0, 16);

  const [form, setForm] = useState({
    studentId: '',
    type: PERMISSION_TYPES[0],
    reason: '',
    destination: '',
    contactDuringLeave: '',
    startTime: nowLocal,
    endTime: laterLocal,
    affectedActivityIds: [] as string[],
    attachmentDataUrl: null as string | null,
    attachmentName: null as string | null,
    reviewerId: '',
  });

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const canSubmit = user.role === 'MAHASANTRI' || user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR';

  // Izin > 24 jam / menginap wajib ditujukan kepada Pengasuh/Musyrif(ah) sejenis kelamin.
  const applicant =
    user.role === 'MAHASANTRI'
      ? dataset.students.find((s) => s.id === user.studentId || s.userId === user.id)
      : dataset.students.find((s) => s.id === form.studentId);
  const formNeedsLetter =
    Boolean(form.startTime && form.endTime) &&
    requiresPermitLetter(form.type, new Date(form.startTime).toISOString(), new Date(form.endTime).toISOString());
  const reviewerOptions = applicant ? eligiblePermitReviewers(dataset.users, applicant.gender) : [];

  const filtered = dataset.permissionRequests.filter((p) => statusFilter === 'ALL' || p.status === statusFilter);

  function handleAttachmentChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 1_050_000) {
      pushToast('error', 'Ukuran berkas bukti maksimal 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const check = validatePermissionAttachment(result, file.name);
      if (!check.ok) {
        pushToast('error', check.error);
        return;
      }
      setForm((prev) => ({
        ...prev,
        attachmentDataUrl: check.dataUrl,
        attachmentName: check.fileName,
      }));
    };
    reader.readAsDataURL(file);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ permission: PermissionRequest; whatsapp: PermitWaPlan | null }>('/api/permissions', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          reviewerId: formNeedsLetter ? form.reviewerId : undefined,
          startTime: new Date(form.startTime).toISOString(),
          endTime: new Date(form.endTime).toISOString(),
        }),
      });
      await refreshState();
      setCreateOpen(false);
      setForm({ ...form, reason: '', destination: '', attachmentDataUrl: null, attachmentName: null, reviewerId: '' });
      pushToast('success', formNeedsLetter ? 'Pengajuan izin terkirim ke Pengasuh/Musyrif(ah) yang Anda pilih.' : 'Pengajuan izin terkirim.');
      if (res.whatsapp) setWaState({ perm: res.permission, plan: res.whatsapp });
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengirim pengajuan izin.');
    } finally {
      setSubmitting(false);
    }
  }

  async function openWhatsapp(perm: PermissionRequest) {
    try {
      const res = await apiFetch<{ whatsapp: PermitWaPlan | null }>(`/api/permissions/${perm.id}/whatsapp`);
      if (!res.whatsapp) {
        pushToast('info', 'Tidak ada pemberitahuan WhatsApp untuk dikirim dari akun Anda pada tahap ini.');
        return;
      }
      setDetailPerm(null);
      setWaState({ perm, plan: res.whatsapp });
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyiapkan pesan WhatsApp.');
    }
  }

  async function handleAction(permId: string, decision: PermitAction) {
    setSubmitting(true);
    try {
      const res = await apiFetch<{ permission: PermissionRequest; whatsapp: PermitWaPlan | null }>(`/api/permissions/${permId}/action`, {
        method: 'POST',
        body: JSON.stringify({ decision, note: actionNote, signatureMode }),
      });
      await refreshState();
      if (res.whatsapp) {
        setDetailPerm(null);
        setWaState({ perm: res.permission, plan: res.whatsapp });
      } else {
        setDetailPerm(res.permission);
      }
      setActionNote('');
      pushToast(
        'success',
        res.permission.permitLetter && decision === 'DISETUJUI'
          ? `Surat Izin ${res.permission.permitLetter.number} terbit.`
          : `Status izin: ${permissionStatusLabel(res.permission)}.`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses perizinan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          {!embedded && <h1 className="text-xl font-bold text-[#093F69]">Layanan Perizinan Mahasantri</h1>}
          <p className="text-xs text-[#64748B]">
            Izin lebih dari 24 jam/menginap ditujukan ke Pengasuh/Musyrif(ah) pilihan mahasantri untuk dipertimbangkan atau
            direkomendasikan ke Pimpinan (Mudir/Sekretaris). Izin singkat (≤ 24 jam) diputuskan Pengasuh/Musyrif(ah) asrama, sedangkan
            Mudabbir/Mudabbirah mengonfirmasi kepulangan mahasantri di lantainya.
          </p>
        </div>
        {canSubmit && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajukan Izin Digital
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {['ALL', 'MENUNGGU_VERIFIKASI', 'MENUNGGU_PERSETUJUAN', 'DISETUJUI', 'DITOLAK', 'SELESAI'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              statusFilter === st
                ? 'bg-[#005F99] text-white border-[#005F99]'
                : 'bg-white text-[#64748B] border-slate-200 hover:bg-slate-50'
            }`}
          >
            {st === 'ALL' ? `Semua (${dataset.permissionRequests.length})` : PERMISSION_STATUS_LABELS[st] ?? st}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="Belum ada data perizinan" description="Tidak ditemukan pengajuan izin pada filter yang dipilih." />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#64748B]">
                <th className="py-2.5 px-3">Kode</th>
                <th className="py-2.5 px-3">Mahasantri</th>
                <th className="py-2.5 px-3">Jenis &amp; Tujuan</th>
                <th className="py-2.5 px-3">Rentang Waktu (WITA)</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-mono font-semibold text-[#005F99]">{p.code}</td>
                  <td className="py-2.5 px-3">
                    <p className="font-semibold text-[#1E293B]">{p.studentName}</p>
                    <p className="font-mono text-[11px] text-[#64748B]">{p.nim}</p>
                  </td>
                  <td className="py-2.5 px-3">
                    <p className="font-medium text-[#1E293B]">{p.type}</p>
                    <p className="text-[11px] text-[#64748B] truncate max-w-[220px]">{p.destination}</p>
                    {p.attachmentName && (
                      <p className="inline-flex items-center gap-1 text-[10px] font-medium text-[#005F99] mt-0.5">
                        <Paperclip className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[180px]">{p.attachmentName}</span>
                      </p>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-[#64748B] tabular-nums">
                    <p>{formatDateTimeWita(p.startTime)}</p>
                    <p>s.d. {formatDateTimeWita(p.endTime)}</p>
                  </td>
                  <td className="py-2.5 px-3">
                    <StatusText status={p.status} label={permissionStatusLabel(p)} />
                    {p.reviewerName && ['MENUNGGU_VERIFIKASI', 'DIAJUKAN'].includes(p.status) && (
                      <p className="text-[10px] text-[#64748B] mt-0.5">ke {p.reviewerName}</p>
                    )}
                    {p.permitLetter && <p className="text-[10px] font-mono text-[#005F99] mt-0.5">{p.permitLetter.number}</p>}
                    {p.isLateReturn && <p className="text-[10px] text-[#DC2626] font-semibold mt-0.5">Terlambat Kembali</p>}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => setDetailPerm(p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#005F99] border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      Detail &amp; Proses
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Permission Modal */}
      <Modal open={createOpen} title="Formulir Pengajuan Izin Digital" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          {user.role !== 'MAHASANTRI' && (
            <div>
              <label className="block font-medium mb-1">Mahasantri</label>
              <select
                required
                value={form.studentId}
                onChange={(e) => setForm({ ...form, studentId: e.target.value, reviewerId: '' })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">-- Pilih Mahasantri --</option>
                {dataset.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nim} — {s.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Jenis Izin</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {PERMISSION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Kontak Dapat Dihubungi</label>
              <input
                type="text"
                required
                value={form.contactDuringLeave}
                onChange={(e) => setForm({ ...form, contactDuringLeave: e.target.value })}
                placeholder="No. HP / WhatsApp"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Waktu Mulai</label>
              <input
                type="datetime-local"
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Waktu Kembali</label>
              <input
                type="datetime-local"
                required
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          {formNeedsLetter && (
            <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg space-y-2">
              <p className="text-[11px] text-[#0C4A6E]">
                Izin ini lebih dari 24 jam/menginap, sehingga memerlukan <strong>Surat Izin</strong>. Pilih Pengasuh/
                {applicant?.gender === 'PUTRI' ? 'Musyrifah' : 'Musyrif'} yang akan mempertimbangkan pengajuan Anda.
              </p>
              <label className="block font-medium" htmlFor="permit-reviewer">
                Ditujukan kepada
              </label>
              <select
                id="permit-reviewer"
                required
                value={form.reviewerId}
                onChange={(e) => setForm({ ...form, reviewerId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">{applicant ? '-- Pilih Pengasuh / Musyrif(ah) --' : '-- Pilih mahasantri terlebih dahulu --'}</option>
                {reviewerOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} — {signerTitleFor(u)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block font-medium mb-1">Tujuan / Lokasi</label>
            <input
              type="text"
              required
              value={form.destination}
              onChange={(e) => setForm({ ...form, destination: e.target.value })}
              placeholder="Contoh: Fakultas Tarbiyah / Rumah Orang Tua"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Alasan Pengajuan</label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="permission-evidence-upload" className="block font-medium text-[#1E293B]">
              Lampiran Bukti Pendukung (Opsional — Surat Sakit / Surat Tugas / Foto, Maks. 1 MB)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="permission-evidence-upload"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/30 rounded-lg hover:bg-sky-50 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{form.attachmentName ? 'Ganti Lampiran' : 'Unggah Bukti (PNG/JPG/PDF)'}</span>
                <input
                  id="permission-evidence-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={handleAttachmentChange}
                  className="hidden"
                />
              </label>
              {form.attachmentName && (
                <div className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <Paperclip className="w-3.5 h-3.5 text-[#005F99]" />
                  <span className="text-[11px] font-medium text-[#1E293B] truncate max-w-[200px]">
                    {form.attachmentName}
                  </span>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, attachmentDataUrl: null, attachmentName: null }))}
                    aria-label="Hapus lampiran bukti"
                    className="text-slate-400 hover:text-[#DC2626]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
            {form.attachmentDataUrl && form.attachmentDataUrl.startsWith('data:image/') && (
              <img
                src={form.attachmentDataUrl}
                alt="Pratinjau bukti pendukung izin"
                className="max-h-36 rounded-lg border border-slate-200 object-contain bg-slate-50 p-1"
              />
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
            >
              Kirim Pengajuan
            </button>
          </div>
        </form>
      </Modal>

      {/* Permission Detail, Digital Proof & Approval Actions Modal */}
      <Modal
        open={Boolean(detailPerm)}
        title={detailPerm ? `Bukti & Riwayat Izin ${detailPerm.code}` : ''}
        subtitle={detailPerm ? `${detailPerm.studentName} (${detailPerm.nim}) · ${detailPerm.type}` : ''}
        onClose={() => setDetailPerm(null)}
        maxWidth="max-w-xl"
      >
        {detailPerm && (
          <div className="space-y-5 text-xs">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#1E293B]">Status Saat Ini</span>
                <StatusText status={detailPerm.status} label={permissionStatusLabel(detailPerm)} />
              </div>
              {detailPerm.reviewerName && (
                <p className="text-[#64748B]">
                  <strong>Ditujukan kepada:</strong> {detailPerm.reviewerName}
                  {detailPerm.recommendation && <> · <strong>Direkomendasikan</strong> ke Mudir/Sekretaris oleh {detailPerm.recommendation.byName}</>}
                </p>
              )}
              <p className="text-[#64748B]">
                <strong>Tujuan:</strong> {detailPerm.destination} · <strong>Kontak:</strong> {detailPerm.contactDuringLeave}
              </p>
              <p className="text-[#1E293B]">
                <strong>Alasan:</strong> {detailPerm.reason}
              </p>
              <p className="text-[#64748B] tabular-nums">
                <strong>Periode:</strong> {formatDateTimeWita(detailPerm.startTime)} s.d. {formatDateTimeWita(detailPerm.endTime)}
              </p>
            </div>

            {detailPerm.attachmentDataUrl && isSafeAttachmentPreviewUrl(detailPerm.attachmentDataUrl) && (
              <div className="p-4 bg-white border border-slate-200 rounded-lg space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[#093F69] inline-flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5" />
                    Lampiran Bukti Pendukung
                  </p>
                  <a
                    href={detailPerm.attachmentDataUrl}
                    download={detailPerm.attachmentName || `Bukti_${detailPerm.code}`}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005F99] hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh ({detailPerm.attachmentName || 'Lampiran'})
                  </a>
                </div>
                {detailPerm.attachmentDataUrl.startsWith('data:image/') ? (
                  <img
                    src={detailPerm.attachmentDataUrl}
                    alt={`Lampiran bukti ${detailPerm.code}`}
                    className="max-h-60 w-full object-contain rounded-lg border border-slate-200 bg-slate-50 p-1"
                  />
                ) : (
                  <p className="text-[11px] text-[#64748B]">
                    Dokumen PDF terlampir (<span className="font-mono text-[#1E293B]">{detailPerm.attachmentName}</span>). Klik tombol Unduh di kanan atas untuk memeriksa berkas.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <p className="font-semibold text-[#1E293B]">Riwayat Verifikasi &amp; Persetujuan</p>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {detailPerm.history.map((h, i) => (
                  <div key={i} className="p-3 space-y-0.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#1E293B]">{h.step} — {h.actorName}</span>
                      <StatusText status={h.decision} />
                    </div>
                    <p className="text-[#64748B]">{h.note}</p>
                    <p className="text-[10px] text-slate-400 tabular-nums">{formatDateTimeWita(h.timestamp)}</p>
                  </div>
                ))}
              </div>
            </div>

            {detailPerm.permitLetter && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#166534]">Surat Izin elektronik telah terbit</p>
                  <p className="text-[11px] text-[#166534]">
                    <span className="font-mono">{detailPerm.permitLetter.number}</span> · ditandatangani {detailPerm.permitLetter.signer.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLetterPerm(detailPerm)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 font-semibold text-white bg-[#16A34A] rounded-lg whitespace-nowrap"
                >
                  <FileSignature className="w-3.5 h-3.5" /> Lihat Surat Izin
                </button>
              </div>
            )}

            {lastPermitWaEvent(detailPerm)?.actorId === user.id && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void openWhatsapp(detailPerm)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-[#15803D] border border-[#16A34A] rounded-lg hover:bg-green-50"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Kirim via WhatsApp
                </button>
              </div>
            )}

            {(() => {
              const actions = allowedPermitActions(user, detailPerm);
              if (!actions.length) return null;
              const issuesLetter = detailPerm.requiresLeaderApproval && actions.includes('DISETUJUI');
              return (
                <div className="space-y-3 pt-3 border-t border-slate-200">
                  {!actions.includes('SELESAI') && (
                    <div>
                      <label className="block font-medium mb-1" htmlFor="permit-action-note">
                        Catatan / alasan {actions.includes('DITOLAK') ? '(wajib bila menolak)' : ''}
                      </label>
                      <input
                        id="permit-action-note"
                        type="text"
                        value={actionNote}
                        onChange={(e) => setActionNote(e.target.value)}
                        placeholder="Tuliskan pertimbangan Anda…"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  )}
                  {issuesLetter && <SignatureModePicker user={user} value={signatureMode} onChange={setSignatureMode} />}
                  <div className="flex flex-wrap gap-2">
                    {actions.includes('DISETUJUI') && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleAction(detailPerm.id, 'DISETUJUI')}
                        className="inline-flex items-center gap-1 px-3.5 py-2 font-semibold text-white bg-[#16A34A] rounded-lg"
                      >
                        <Check className="w-3.5 h-3.5" /> {issuesLetter ? 'Setujui & Terbitkan Surat Izin' : 'Setujui Izin'}
                      </button>
                    )}
                    {actions.includes('REKOMENDASI') && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleAction(detailPerm.id, 'REKOMENDASI')}
                        className="inline-flex items-center gap-1 px-3.5 py-2 font-semibold text-white bg-[#0075BA] rounded-lg"
                      >
                        <Send className="w-3.5 h-3.5" /> Rekomendasikan ke Mudir/Sekretaris
                      </button>
                    )}
                    {actions.includes('SELESAI') && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleAction(detailPerm.id, 'SELESAI')}
                        className="px-3.5 py-2 font-semibold text-white bg-[#005F99] rounded-lg"
                      >
                        Konfirmasi Sudah Kembali (Selesai)
                      </button>
                    )}
                    {actions.includes('DITOLAK') && (
                      <button
                        type="button"
                        disabled={submitting || actionNote.trim().length < 5}
                        title={actionNote.trim().length < 5 ? 'Isi alasan penolakan terlebih dahulu' : undefined}
                        onClick={() => void handleAction(detailPerm.id, 'DITOLAK')}
                        className="inline-flex items-center gap-1 px-3.5 py-2 font-semibold text-white bg-[#DC2626] rounded-lg disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" /> Tolak
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </Modal>

      <WhatsAppNotifyModal perm={waState?.perm ?? null} plan={waState?.plan ?? null} onClose={() => setWaState(null)} />

      <Modal
        open={Boolean(letterPerm)}
        title="Surat Izin Elektronik"
        subtitle={letterPerm?.permitLetter?.number}
        onClose={() => setLetterPerm(null)}
        maxWidth="max-w-2xl"
      >
        {letterPerm && (() => {
          const doc = buildPermitLetterDoc(letterPerm, dataset);
          if (!doc) return null;
          return (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    void downloadLetterPdf(doc, dataset.institution, letterPerm.permitLetter!.number).catch((err) =>
                      pushToast('error', err instanceof Error ? err.message : 'Gagal membuat PDF.')
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh PDF
                </button>
              </div>
              <LetterDocumentView doc={doc} inst={dataset.institution} />
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
