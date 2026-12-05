import React, { useMemo, useState } from 'react';
import { Download, Eye, FileSignature, FileText, Hash, Plus, Save, XCircle } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { EmptyState, LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { Field, StudentSelect, TabBar, inputClass, primaryButtonClass, secondaryButtonClass } from '../components/ReligiousUi';
import { LetterDocumentView } from '../components/LetterDocumentView';
import { SignatureModePicker } from '../components/SignatureModePicker';
import { formatDateTimeWita, formatDateWita } from '../lib/domainLogic';
import {
  canSignLetters,
  fillLetterTemplate,
  formatPermitNumber,
  getOfficialLetterType,
  LETTER_GROUP_LABELS,
  OFFICIAL_LETTER_TYPES,
  peekPermitSequence,
  validatePermitNumberFormat,
  type OfficialLetterType,
} from '../lib/letterAdministration';
import { buildOfficialLetterDoc, buildPermitLetterDoc, downloadLetterPdf, type LetterDocModel } from '../lib/letterDocument';
import type { LetterRecord, PermissionRequest, SignatureMode } from '../types/simahad';

type Tab = 'resmi' | 'izin';
type GroupFilter = 'ALL' | OfficialLetterType['group'] | 'MASUK';

const LETTER_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draf',
  DIAJUKAN: 'Diajukan',
  DIVERIFIKASI: 'Diverifikasi',
  DISETUJUI: 'Disetujui',
  DITERBITKAN: 'Diterbitkan',
  DIBATALKAN: 'Dibatalkan',
};

const GROUP_ORDER: OfficialLetterType['group'][] = ['PERINGATAN', 'KIP_EVALUASI', 'KETERANGAN', 'PEMBINAAN_LAINNYA'];

function hasNumber(letter: LetterRecord): boolean {
  return Boolean(letter.letterNumber) && !/^DRAFT-/i.test(letter.letterNumber);
}

function emptyCreateForm(isStudent: boolean) {
  const first = isStudent ? OFFICIAL_LETTER_TYPES.find((t) => t.studentCanRequest)! : OFFICIAL_LETTER_TYPES[0];
  return {
    direction: (isStudent ? 'PENGAJUAN_MAHASANTRI' : 'KELUAR') as LetterRecord['direction'],
    type: first.type,
    studentId: '',
    recipientTo: first.defaultRecipient?.to ?? '',
    recipientInstitution: first.defaultRecipient?.institution ?? '',
    recipientPlace: first.defaultRecipient?.place ?? 'Tempat',
    subject: '',
    body: first.bodyTemplate,
    bodyEdited: false,
    attachmentNote: '-',
    letterNumber: '',
    requesterName: '',
  };
}

export default function LettersPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [tab, setTab] = useState<Tab>('resmi');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [preview, setPreview] = useState<{ doc: LetterDocModel; fileName: string; heading: string } | null>(null);
  const [publishTarget, setPublishTarget] = useState<LetterRecord | null>(null);
  const [publishForm, setPublishForm] = useState<{ letterNumber: string; signatureMode: SignatureMode }>({ letterNumber: '', signatureMode: 'QR' });
  const [submitting, setSubmitting] = useState(false);
  const isStudent = user?.role === 'MAHASANTRI';
  const [form, setForm] = useState(() => emptyCreateForm(isStudent));
  const [numberingForm, setNumberingForm] = useState<{ format: string; nextNumber: string; padding: string; resetYearly: boolean } | null>(null);

  const issuedPermits = useMemo(
    () =>
      (dataset?.permissionRequests ?? [])
        .filter((p): p is PermissionRequest & { permitLetter: NonNullable<PermissionRequest['permitLetter']> } => Boolean(p.permitLetter))
        .sort((a, b) => b.permitLetter.issuedAt.localeCompare(a.permitLetter.issuedAt)),
    [dataset]
  );

  if (loading || !dataset || !user) return <LoadingSkeleton rows={5} />;

  const canProcess = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH'].includes(user.role);
  const canSign = canSignLetters(user.role);
  const canManageNumbering = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN'].includes(user.role);
  const inst = dataset.institution;
  const catalog = getOfficialLetterType(form.type);
  const selectedStudent = dataset.students.find((s) => s.id === form.studentId);
  const numbering = dataset.permitNumbering;

  const letters = dataset.letters.filter((l) => {
    if (groupFilter === 'ALL') return true;
    if (groupFilter === 'MASUK') return l.direction === 'MASUK';
    return getOfficialLetterType(l.type)?.group === groupFilter;
  });

  function applyType(type: string, studentId = form.studentId) {
    const t = getOfficialLetterType(type);
    const student = dataset!.students.find((s) => s.id === studentId);
    setForm((prev) => ({
      ...prev,
      type,
      recipientTo: fillLetterTemplate(t?.defaultRecipient?.to ?? '', student),
      recipientInstitution: t?.defaultRecipient?.institution ?? '',
      recipientPlace: t?.defaultRecipient?.place ?? 'Tempat',
      subject: prev.subject,
      body: prev.bodyEdited ? prev.body : fillLetterTemplate(t?.bodyTemplate ?? '', student),
      studentId,
    }));
  }

  function openCreate() {
    setForm(emptyCreateForm(isStudent));
    setCreateOpen(true);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload =
        form.direction === 'MASUK'
          ? { direction: 'MASUK', letterNumber: form.letterNumber, requesterName: form.requesterName, subject: form.subject }
          : {
              direction: form.direction,
              type: form.type,
              studentId: catalog?.requiresStudent ? form.studentId : undefined,
              subject: form.subject,
              body: form.body,
              letterNumber: form.letterNumber,
              attachmentNote: form.attachmentNote,
              recipient:
                catalog?.layout === 'DINAS'
                  ? { to: form.recipientTo, institution: form.recipientInstitution, place: form.recipientPlace }
                  : undefined,
            };
      await apiFetch('/api/letters', { method: 'POST', body: JSON.stringify(payload) });
      await refreshState();
      setCreateOpen(false);
      pushToast('success', isStudent ? 'Pengajuan surat keterangan terkirim.' : 'Surat berhasil dicatat.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan surat.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatus(id: string, status: string, extra: Record<string, unknown> = {}) {
    setSubmitting(true);
    try {
      await apiFetch(`/api/letters/${id}/status`, { method: 'POST', body: JSON.stringify({ status, ...extra }) });
      await refreshState();
      pushToast('success', `Status surat: ${LETTER_STATUS_LABELS[status] ?? status}.`);
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui status surat.');
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  function openPublish(letter: LetterRecord) {
    setPublishTarget(letter);
    setPublishForm({ letterNumber: hasNumber(letter) ? letter.letterNumber : '', signatureMode: user!.signatureDataUrl ? 'TTD' : 'QR' });
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!publishTarget) return;
    const ok = await handleStatus(publishTarget.id, 'DITERBITKAN', publishForm);
    if (ok) setPublishTarget(null);
  }

  function openOfficialPreview(letter: LetterRecord) {
    setPreview({
      doc: buildOfficialLetterDoc(letter, dataset!),
      fileName: hasNumber(letter) ? letter.letterNumber : `DRAF_${letter.id}`,
      heading: letter.type,
    });
  }

  function openPermitPreview(perm: PermissionRequest) {
    const doc = buildPermitLetterDoc(perm, dataset!);
    if (doc) setPreview({ doc, fileName: perm.permitLetter!.number, heading: `Surat Izin · ${perm.studentName}` });
  }

  async function handleDownload(doc: LetterDocModel, fileName: string) {
    try {
      await downloadLetterPdf(doc, inst, fileName);
      void apiFetch('/api/audit/export', { method: 'POST', body: JSON.stringify({ reportName: `Surat ${fileName}`, format: 'PDF' }) }).catch(() => {});
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal membuat PDF.');
    }
  }

  async function saveNumbering(e: React.FormEvent) {
    e.preventDefault();
    if (!numberingForm) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/permit-numbering', {
        method: 'PUT',
        body: JSON.stringify({
          format: numberingForm.format,
          nextNumber: Number(numberingForm.nextNumber),
          padding: Number(numberingForm.padding),
          resetYearly: numberingForm.resetYearly,
        }),
      });
      await refreshState();
      setNumberingForm(null);
      pushToast('success', 'Format penomoran Surat Izin disimpan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan penomoran.');
    } finally {
      setSubmitting(false);
    }
  }

  const nowIso = new Date().toISOString();
  const nextPermitNumber = formatPermitNumber(numbering, peekPermitSequence(numbering, nowIso), nowIso);
  const numberingFormError = numberingForm ? validatePermitNumberFormat(numberingForm.format) : null;
  const numberingPreview =
    numberingForm && !numberingFormError && Number(numberingForm.nextNumber) >= 1
      ? formatPermitNumber({ format: numberingForm.format, padding: Number(numberingForm.padding) || 1 }, Number(numberingForm.nextNumber), nowIso)
      : '—';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Administrasi &amp; Persuratan Digital</h1>
          <p className="text-xs text-[#64748B] max-w-2xl leading-relaxed">
            Surat resmi pembinaan (peringatan, evaluasi KIP Kuliah, keterangan, dan lainnya) memakai nomor dari Kampus yang diisi manual. Surat Izin
            bernomor otomatis Ma’had dan terbit dari menu Perizinan.
          </p>
        </div>
        {tab === 'resmi' && (canProcess || isStudent) && (
          <button type="button" onClick={openCreate} className={primaryButtonClass}>
            <Plus className="w-3.5 h-3.5" />
            {isStudent ? 'Ajukan Surat Keterangan' : 'Buat / Catat Surat'}
          </button>
        )}
      </div>

      <TabBar<Tab>
        tabs={[
          { id: 'resmi', label: 'Surat Resmi & Pembinaan' },
          { id: 'izin', label: `Surat Izin Ma’had (${issuedPermits.length})` },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'resmi' && (
        <>
          {!isStudent && (
            <div className="flex flex-wrap gap-2">
              {(['ALL', ...GROUP_ORDER, 'MASUK'] as GroupFilter[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroupFilter(g)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
                    groupFilter === g ? 'bg-[#005F99] text-white border-[#005F99]' : 'bg-white text-[#64748B] border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {g === 'ALL' ? 'Semua' : g === 'MASUK' ? 'Surat Masuk' : LETTER_GROUP_LABELS[g]}
                </button>
              ))}
            </div>
          )}

          {letters.length === 0 ? (
            <EmptyState title="Belum ada surat" description="Tidak ada surat pada kategori ini." />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[#64748B]">
                    <th className="py-2.5 px-3">Nomor Surat</th>
                    <th className="py-2.5 px-3">Jenis</th>
                    <th className="py-2.5 px-3">Perihal &amp; Tujuan</th>
                    <th className="py-2.5 px-3">Tanggal</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {letters.map((l) => {
                    const isIncoming = l.direction === 'MASUK';
                    const final = l.status === 'DITERBITKAN' || l.status === 'DIBATALKAN';
                    const showPublish = !isIncoming && !final && canSign && (l.status === 'DISETUJUI' || user.role === 'PIMPINAN');
                    return (
                      <tr key={l.id} className="align-top">
                        <td className="py-2.5 px-3">
                          {hasNumber(l) ? (
                            <span className="font-mono font-semibold text-[#005F99] break-all">{l.letterNumber}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#B45309]">
                              <Hash className="w-3 h-3" /> Belum bernomor
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 max-w-[220px]">
                          <p className="font-medium text-[#1E293B]">{l.type}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {isIncoming ? 'Surat Masuk' : l.direction === 'PENGAJUAN_MAHASANTRI' ? 'Pengajuan Mahasantri' : 'Surat Keluar'}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 max-w-sm">
                          <p className="text-[#1E293B]">{l.subject}</p>
                          {l.studentName && (
                            <p className="text-[11px] text-[#64748B]">
                              Mahasantri: {l.studentName} ({l.studentNim})
                            </p>
                          )}
                          {l.recipient?.to && <p className="text-[11px] text-[#64748B]">Kepada: {l.recipient.to}{l.recipient.institution ? `, ${l.recipient.institution}` : ''}</p>}
                          {isIncoming && <p className="text-[11px] text-[#64748B]">Dari: {l.requesterName}</p>}
                          {l.dispositionNote && <p className="text-[11px] text-[#0075BA]">Catatan: {l.dispositionNote}</p>}
                          {l.signer && <p className="text-[11px] text-[#64748B]">Ditandatangani: {l.signer.name} ({l.signatureMode === 'TTD' ? 'TTD asli' : 'QR Code'})</p>}
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">{formatDateWita(l.issuedAt || l.createdAt)}</td>
                        <td className="py-2.5 px-3">
                          <StatusText status={l.status} />
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                            {canProcess && l.status === 'DIAJUKAN' && (
                              <button type="button" disabled={submitting} onClick={() => void handleStatus(l.id, 'DIVERIFIKASI')} className="px-2.5 py-1 text-xs font-semibold text-white bg-[#0075BA] rounded-md hover:bg-[#005F99]">
                                Verifikasi
                              </button>
                            )}
                            {canProcess && l.status === 'DIVERIFIKASI' && (
                              <button type="button" disabled={submitting} onClick={() => void handleStatus(l.id, 'DISETUJUI')} className="px-2.5 py-1 text-xs font-semibold text-white bg-[#005F99] rounded-md hover:bg-[#0075BA]">
                                Setujui
                              </button>
                            )}
                            {showPublish && (
                              <button type="button" onClick={() => openPublish(l)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#1A9343] rounded-md hover:bg-emerald-700">
                                <FileSignature className="w-3 h-3" /> Terbitkan
                              </button>
                            )}
                            {canProcess && !final && (
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => void handleStatus(l.id, 'DIBATALKAN', { dispositionNote: 'Dibatalkan oleh petugas.' })}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[#DC2626] border border-red-200 rounded-md hover:bg-red-50"
                              >
                                <XCircle className="w-3 h-3" /> Batalkan
                              </button>
                            )}
                            {!isIncoming && l.status !== 'DIBATALKAN' && (canProcess || l.status === 'DITERBITKAN') && (
                              <button type="button" onClick={() => openOfficialPreview(l)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#005F99] border border-[#005F99]/30 rounded-md hover:bg-sky-50">
                                <Eye className="w-3 h-3" /> {l.status === 'DITERBITKAN' ? 'Lihat' : 'Pratinjau'}
                              </button>
                            )}
                            {!canProcess && l.status !== 'DITERBITKAN' && <span className="text-[11px] text-[#64748B]">Sedang diproses</span>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'izin' && (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#1E293B]">Penomoran Surat Izin Ma’had</h2>
                <p className="text-[11px] text-[#64748B]">
                  Format <span className="font-mono">{numbering.format}</span> · nomor berikutnya{' '}
                  <span className="font-mono font-semibold text-[#005F99]">{nextPermitNumber}</span>
                  {numbering.resetYearly ? ' · kembali ke 1 setiap tahun' : ''}
                </p>
              </div>
              {canManageNumbering && !numberingForm && (
                <button
                  type="button"
                  onClick={() =>
                    setNumberingForm({
                      format: numbering.format,
                      nextNumber: String(peekPermitSequence(numbering, nowIso)),
                      padding: String(numbering.padding),
                      resetYearly: numbering.resetYearly,
                    })
                  }
                  className={secondaryButtonClass}
                >
                  <Hash className="w-3.5 h-3.5" /> Atur Format Nomor
                </button>
              )}
            </div>
            {numberingForm && (
              <form onSubmit={saveNumbering} className="grid grid-cols-1 sm:grid-cols-[2fr_1fr_1fr] gap-3 pt-3 border-t border-slate-100 text-xs">
                <Field label="Format nomor" hint="Penanda: {NOMOR} nomor urut (wajib), {BULAN_ROMAWI}, {BULAN}, {TAHUN}.">
                  <input value={numberingForm.format} onChange={(e) => setNumberingForm({ ...numberingForm, format: e.target.value })} className={`${inputClass} font-mono`} />
                </Field>
                <Field label="Nomor urut berikutnya" hint="Isi sesuai nomor terakhir di buku agenda + 1.">
                  <input type="number" min={1} value={numberingForm.nextNumber} onChange={(e) => setNumberingForm({ ...numberingForm, nextNumber: e.target.value })} className={inputClass} />
                </Field>
                <Field label="Jumlah digit">
                  <input type="number" min={1} max={6} value={numberingForm.padding} onChange={(e) => setNumberingForm({ ...numberingForm, padding: e.target.value })} className={inputClass} />
                </Field>
                <label className="sm:col-span-3 inline-flex items-center gap-2 text-[#1E293B]">
                  <input type="checkbox" checked={numberingForm.resetYearly} onChange={(e) => setNumberingForm({ ...numberingForm, resetYearly: e.target.checked })} />
                  Nomor urut kembali ke 1 setiap pergantian tahun
                </label>
                <div className="sm:col-span-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className={numberingFormError ? 'text-[#DC2626]' : 'text-[#64748B]'}>
                    {numberingFormError ?? (
                      <>
                        Contoh nomor berikutnya: <span className="font-mono font-semibold text-[#005F99]">{numberingPreview}</span>
                      </>
                    )}
                  </p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setNumberingForm(null)} className="px-3 py-2 border border-slate-200 rounded-lg">
                      Batal
                    </button>
                    <button type="submit" disabled={submitting || Boolean(numberingFormError)} className={primaryButtonClass}>
                      <Save className="w-3.5 h-3.5" /> Simpan
                    </button>
                  </div>
                </div>
              </form>
            )}
          </section>

          {issuedPermits.length === 0 ? (
            <EmptyState title="Belum ada Surat Izin terbit" description="Surat Izin terbit otomatis saat izin lebih dari 24 jam disetujui di menu Perizinan." />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[#64748B]">
                    <th className="py-2.5 px-3">Nomor Surat Izin</th>
                    <th className="py-2.5 px-3">Mahasantri</th>
                    <th className="py-2.5 px-3">Jenis &amp; Masa Izin</th>
                    <th className="py-2.5 px-3">Ditandatangani</th>
                    <th className="py-2.5 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {issuedPermits.map((p) => (
                    <tr key={p.id} className="align-top">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#005F99]">{p.permitLetter.number}</td>
                      <td className="py-2.5 px-3">
                        <p className="font-semibold text-[#1E293B]">{p.studentName}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">{p.nim}</p>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="text-[#1E293B]">{p.type}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {formatDateTimeWita(p.startTime)} s.d. {formatDateTimeWita(p.endTime)}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="text-[#1E293B]">{p.permitLetter.signer.name}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {p.permitLetter.signer.title} · {p.permitLetter.signatureMode === 'TTD' ? 'TTD asli' : 'QR Code'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button type="button" onClick={() => openPermitPreview(p)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#005F99] border border-[#005F99]/30 rounded-md hover:bg-sky-50">
                          <Eye className="w-3 h-3" /> Lihat
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Pratinjau surat */}
      <Modal open={Boolean(preview)} title={preview?.doc.isDraft ? 'Pratinjau Draf Surat' : 'Dokumen Surat Elektronik'} subtitle={preview?.heading} onClose={() => setPreview(null)} maxWidth="max-w-2xl">
        {preview && (
          <div className="space-y-4">
            <div className="flex items-center justify-end">
              <button type="button" onClick={() => void handleDownload(preview.doc, preview.fileName)} className={primaryButtonClass}>
                <Download className="w-3.5 h-3.5" /> {preview.doc.isDraft ? 'Unduh Draf PDF' : 'Unduh PDF'}
              </button>
            </div>
            <LetterDocumentView doc={preview.doc} inst={inst} />
          </div>
        )}
      </Modal>

      {/* Terbitkan surat resmi */}
      <Modal open={Boolean(publishTarget)} title="Terbitkan Surat Resmi" subtitle={publishTarget?.type} onClose={() => setPublishTarget(null)}>
        {publishTarget && (
          <form onSubmit={handlePublish} className="space-y-4 text-xs">
            <Field label="Nomor surat dari Kampus" hint="Nomor surat resmi diberikan oleh Kampus dan diisi manual.">
              <input required minLength={3} value={publishForm.letterNumber} onChange={(e) => setPublishForm({ ...publishForm, letterNumber: e.target.value })} placeholder="Contoh: B-123/Un.23/UPT.MA/PP.00.9/12/2026" className={`${inputClass} font-mono`} />
            </Field>
            <SignatureModePicker user={user} value={publishForm.signatureMode} onChange={(signatureMode) => setPublishForm({ ...publishForm, signatureMode })} />
            <p className="text-[11px] text-[#64748B]">
              Surat akan ditandatangani atas nama <strong>{user.fullName}</strong>.
              {getOfficialLetterType(publishTarget.type)?.notifyAllStaff && ' Semua pengurus dan mahasantri yang bersangkutan akan menerima pemberitahuan.'}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPublishTarget(null)} className="px-4 py-2 border border-slate-200 rounded-lg">
                Batal
              </button>
              <button type="submit" disabled={submitting} className={primaryButtonClass}>
                <FileText className="w-3.5 h-3.5" /> Terbitkan Surat
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Buat surat */}
      <Modal open={createOpen} title={isStudent ? 'Pengajuan Surat Keterangan' : 'Buat / Catat Surat'} onClose={() => setCreateOpen(false)} maxWidth="max-w-2xl">
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          {!isStudent && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg w-fit">
              {(['KELUAR', 'MASUK'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setForm({ ...form, direction: d })}
                  className={`px-3 py-1.5 font-semibold rounded-md ${form.direction === d ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B]'}`}
                >
                  {d === 'KELUAR' ? 'Surat Keluar' : 'Catat Surat Masuk'}
                </button>
              ))}
            </div>
          )}

          {form.direction === 'MASUK' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Nomor surat masuk">
                  <input required minLength={3} value={form.letterNumber} onChange={(e) => setForm({ ...form, letterNumber: e.target.value })} className={`${inputClass} font-mono`} />
                </Field>
                <Field label="Asal surat">
                  <input required value={form.requesterName} onChange={(e) => setForm({ ...form, requesterName: e.target.value })} placeholder="Contoh: Wakil Rektor III UIN Kendari" className={inputClass} />
                </Field>
              </div>
              <Field label="Perihal">
                <input required minLength={5} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className={inputClass} />
              </Field>
            </>
          ) : (
            <>
              <Field label={isStudent ? 'Jenis surat keterangan' : 'Jenis / perihal surat'}>
                <select value={form.type} onChange={(e) => applyType(e.target.value)} className={inputClass}>
                  {GROUP_ORDER.map((g) => {
                    const items = OFFICIAL_LETTER_TYPES.filter((t) => t.group === g && (!isStudent || t.studentCanRequest));
                    if (!items.length) return null;
                    return (
                      <optgroup key={g} label={LETTER_GROUP_LABELS[g]}>
                        {items.map((t) => (
                          <option key={t.type} value={t.type}>
                            {t.type}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </Field>

              {!isStudent && catalog?.requiresStudent && (
                <Field label="Mahasantri yang bersangkutan">
                  <StudentSelect students={dataset.students} value={form.studentId} onChange={(id) => applyType(form.type, id)} />
                </Field>
              )}

              {!isStudent && catalog?.layout === 'DINAS' && (
                <fieldset className="p-3 border border-slate-200 rounded-lg space-y-3">
                  <legend className="px-1 font-semibold text-[#093F69]">Tujuan surat</legend>
                  <Field label="Kepada Yth. (jabatan atau nama)">
                    <input required minLength={3} value={form.recipientTo} onChange={(e) => setForm({ ...form, recipientTo: e.target.value })} placeholder="Contoh: Wakil Rektor Bidang Kemahasiswaan dan Kerja Sama" className={inputClass} />
                  </Field>
                  <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr] gap-3">
                    <Field label="Instansi / unit">
                      <input value={form.recipientInstitution} onChange={(e) => setForm({ ...form, recipientInstitution: e.target.value })} placeholder="Contoh: Universitas Islam Negeri Kendari" className={inputClass} />
                    </Field>
                    <Field label="di –">
                      <input value={form.recipientPlace} onChange={(e) => setForm({ ...form, recipientPlace: e.target.value })} placeholder="Tempat" className={inputClass} />
                    </Field>
                  </div>
                </fieldset>
              )}

              <Field label={isStudent ? 'Keperluan surat' : 'Perihal'}>
                <input
                  required
                  minLength={5}
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder={isStudent ? 'Contoh: Persyaratan administrasi KIP Kuliah' : 'Ringkas perihal surat'}
                  className={inputClass}
                />
              </Field>

              {!isStudent && (
                <>
                  <Field label="Isi surat" hint="Kerangka isi terisi otomatis sesuai jenis surat; sesuaikan seperlunya.">
                    <textarea rows={7} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value, bodyEdited: true })} className={`${inputClass} leading-relaxed`} />
                  </Field>
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_2fr] gap-3">
                    <Field label="Lampiran">
                      <input value={form.attachmentNote} onChange={(e) => setForm({ ...form, attachmentNote: e.target.value })} placeholder="-" className={inputClass} />
                    </Field>
                    <Field label="Nomor surat dari Kampus (boleh menyusul)" hint="Wajib diisi sebelum surat diterbitkan.">
                      <input value={form.letterNumber} onChange={(e) => setForm({ ...form, letterNumber: e.target.value })} placeholder="Contoh: B-123/Un.23/UPT.MA/PP.00.9/12/2026" className={`${inputClass} font-mono`} />
                    </Field>
                  </div>
                </>
              )}
              {!isStudent && catalog?.requiresStudent && !selectedStudent && <p className="text-[11px] text-[#B45309]">Pilih mahasantri terlebih dahulu.</p>}
            </>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || (form.direction !== 'MASUK' && !isStudent && Boolean(catalog?.requiresStudent) && !selectedStudent)}
              className={primaryButtonClass}
            >
              {isStudent ? 'Kirim Pengajuan' : 'Simpan Surat'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
