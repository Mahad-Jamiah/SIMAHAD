import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Eye, FileSignature, FileText, Hash, Info, MessageCircle, Plus, Save, XCircle } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { EmptyState, LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { Field, StudentSelect, TabBar, inputClass, primaryButtonClass, secondaryButtonClass } from '../components/ReligiousUi';
import { LetterDocumentView } from '../components/LetterDocumentView';
import { SignatureModePicker } from '../components/SignatureModePicker';
import { ParentWhatsAppNotifyModal, ParentWhatsAppRecipientsPanel } from '../components/ParentWhatsAppNotifyModal';
import PermissionsPage from './PermissionsPage';
import { formatDateTimeWita, formatDateWita } from '../lib/domainLogic';
import { isSeniorPengasuh, isSystemAdminRole } from '../lib/staffRoles';
import {
  canManageLetterNumbering,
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
import { buildParentLetterWaPlan, type ParentCoachingWaPlan } from '../lib/whatsapp';
import type { LetterRecord, PermissionRequest, SignatureMode } from '../types/simahad';

type Tab = 'perizinan' | 'resmi' | 'izin';
type GroupFilter = 'ALL' | 'PERINGATAN' | 'KIP_EVALUASI' | 'PEMBINAAN_LAINNYA' | 'MASUK';
type PreviewTab = 'dokumen' | 'wa_ortu';

const LETTER_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draf',
  DIAJUKAN: 'Diajukan',
  DIVERIFIKASI: 'Diverifikasi',
  DISETUJUI: 'Disetujui',
  DITERBITKAN: 'Diterbitkan',
  DIBATALKAN: 'Dibatalkan',
};

const OFFICIAL_GROUP_ORDER: OfficialLetterType['group'][] = ['PERINGATAN', 'KIP_EVALUASI', 'PEMBINAAN_LAINNYA'];

function hasNumber(letter: LetterRecord): boolean {
  return Boolean(letter.letterNumber) && !/^DRAFT-/i.test(letter.letterNumber);
}

function emptyCreateForm() {
  const first = OFFICIAL_LETTER_TYPES[0];
  return {
    direction: 'KELUAR' as LetterRecord['direction'],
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
  const [searchParams, setSearchParams] = useSearchParams();
  const queryTab = searchParams.get('tab');

  const isStudent = user?.role === 'MAHASANTRI';
  const isMudabbir = user?.role === 'MUDABBIR';

  const initialTab: Tab =
    queryTab === 'perizinan' || queryTab === 'resmi' || queryTab === 'izin'
      ? queryTab
      : queryTab === 'keterangan'
        ? 'resmi'
        : 'perizinan';

  const [tab, setTabState] = useState<Tab>(initialTab);
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [preview, setPreview] = useState<{
    doc: LetterDocModel;
    fileName: string;
    heading: string;
    parentWaPlan?: ParentCoachingWaPlan | null;
  } | null>(null);
  const [previewTab, setPreviewTab] = useState<PreviewTab>('dokumen');
  const [postPublishWaPlan, setPostPublishWaPlan] = useState<ParentCoachingWaPlan | null>(null);
  const [publishTarget, setPublishTarget] = useState<LetterRecord | null>(null);
  const [publishForm, setPublishForm] = useState<{ signatureMode: SignatureMode }>({ signatureMode: 'QR' });
  const [numberTarget, setNumberTarget] = useState<LetterRecord | null>(null);
  const [numberInput, setNumberInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(() => emptyCreateForm());
  const [numberingForm, setNumberingForm] = useState<{ format: string; nextNumber: string; padding: string; resetYearly: boolean } | null>(null);

  useEffect(() => {
    if (queryTab === 'perizinan' || queryTab === 'resmi' || queryTab === 'izin') {
      if (!isMudabbir || queryTab === 'perizinan') {
        setTabState(queryTab);
      }
    } else if (queryTab === 'keterangan' && !isMudabbir) {
      setTabState('resmi');
    }
  }, [queryTab, isMudabbir]);

  function setTab(next: Tab) {
    setTabState(next);
    setSearchParams({ tab: next }, { replace: true });
  }

  const issuedPermits = useMemo(
    () =>
      (dataset?.permissionRequests ?? [])
        .filter((p): p is PermissionRequest & { permitLetter: NonNullable<PermissionRequest['permitLetter']> } => Boolean(p.permitLetter))
        .sort((a, b) => b.permitLetter.issuedAt.localeCompare(a.permitLetter.issuedAt)),
    [dataset]
  );

  if (loading || !dataset || !user) return <LoadingSkeleton rows={5} />;

  const isAdmin = isSystemAdminRole(user.role);
  const isPimpinan = user.role === 'PIMPINAN';
  const canCreateOfficial = isAdmin || isPimpinan || isSeniorPengasuh(user);
  const canVerifyOfficial = isAdmin || isPimpinan || isSeniorPengasuh(user);
  const canApproveOfficial = isPimpinan;
  const canSign = canSignLetters(user);
  const canManageNumbering = canManageLetterNumbering(user.role);

  const inst = dataset.institution;
  const catalog = getOfficialLetterType(form.type);
  const selectedStudent = dataset.students.find((s) => s.id === form.studentId);
  const numbering = dataset.permitNumbering;

  const officialNonKeteranganLetters = dataset.letters.filter(
    (l) => l.direction !== 'PENGAJUAN_MAHASANTRI' && !l.type.toLowerCase().startsWith('surat keterangan')
  );

  const resmiLetters = officialNonKeteranganLetters.filter((l) => {
    const grp = getOfficialLetterType(l.type)?.group;
    if (groupFilter === 'ALL') return true;
    if (groupFilter === 'MASUK') return l.direction === 'MASUK';
    return grp === groupFilter;
  });

  const availableTabs: { id: Tab; label: string }[] = isMudabbir
    ? [{ id: 'perizinan', label: 'Perizinan Mahasantri' }]
    : [
        { id: 'perizinan', label: `Perizinan Mahasantri (${dataset.permissionRequests.length})` },
        { id: 'resmi', label: `Surat Resmi & Pembinaan (${officialNonKeteranganLetters.length})` },
        { id: 'izin', label: `Arsip & Penomoran Surat Izin (${issuedPermits.length})` },
      ];

  const activeTab: Tab = isMudabbir ? 'perizinan' : tab;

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
    setForm(emptyCreateForm());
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
              letterNumber: canManageNumbering ? form.letterNumber : '',
              attachmentNote: form.attachmentNote,
              recipient:
                catalog?.layout === 'DINAS'
                  ? { to: form.recipientTo, institution: form.recipientInstitution, place: form.recipientPlace }
                  : undefined,
            };
      await apiFetch('/api/letters', { method: 'POST', body: JSON.stringify(payload) });
      await refreshState();
      setCreateOpen(false);
      pushToast('success', 'Surat berhasil dicatat dalam administrasi persuratan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan surat.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatus(id: string, status: string, extra: Record<string, unknown> = {}) {
    setSubmitting(true);
    try {
      const res = await apiFetch<{ letter: LetterRecord; parentWhatsapp?: ParentCoachingWaPlan | null }>(
        `/api/letters/${id}/status`,
        { method: 'POST', body: JSON.stringify({ status, ...extra }) }
      );
      await refreshState();
      pushToast('success', `Status surat: ${LETTER_STATUS_LABELS[status] ?? status}.`);
      return res;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui status surat.');
      return null;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveLetterNumber(e: React.FormEvent) {
    e.preventDefault();
    if (!numberTarget) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/letters/${numberTarget.id}/number`, {
        method: 'PATCH',
        body: JSON.stringify({ letterNumber: numberInput }),
      });
      await refreshState();
      setNumberTarget(null);
      pushToast('success', 'Nomor surat berhasil disimpan oleh Admin.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan nomor surat.');
    } finally {
      setSubmitting(false);
    }
  }

  function openPublish(letter: LetterRecord) {
    setPublishTarget(letter);
    setPublishForm({ signatureMode: user!.signatureDataUrl ? 'TTD' : 'QR' });
  }

  function buildParentWaForLetter(letter: LetterRecord): ParentCoachingWaPlan | null {
    if (isStudent || isMudabbir) return null;
    if (letter.status !== 'DITERBITKAN' || !letter.studentId) return null;
    const student = dataset!.students.find((s) => s.id === letter.studentId);
    if (!student) return null;
    return buildParentLetterWaPlan(letter, student, {
      fullName: user!.fullName,
      roleLabel: user!.roleLabel,
    });
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!publishTarget) return;
    const res = await handleStatus(publishTarget.id, 'DITERBITKAN', { signatureMode: publishForm.signatureMode });
    if (res) {
      setPublishTarget(null);
      if (res.parentWhatsapp) {
        setPostPublishWaPlan(res.parentWhatsapp);
      }
    }
  }

  function openOfficialPreview(letter: LetterRecord, initialView: PreviewTab = 'dokumen') {
    const parentWaPlan = buildParentWaForLetter(letter);
    setPreviewTab(initialView === 'wa_ortu' && parentWaPlan ? 'wa_ortu' : 'dokumen');
    setPreview({
      doc: buildOfficialLetterDoc(letter, dataset!),
      fileName: hasNumber(letter) ? letter.letterNumber : `DRAF_${letter.id}`,
      heading: letter.type,
      parentWaPlan,
    });
  }

  function openPermitPreview(perm: PermissionRequest) {
    const doc = buildPermitLetterDoc(perm, dataset!);
    if (doc) {
      setPreviewTab('dokumen');
      setPreview({ doc, fileName: perm.permitLetter!.number, heading: `Surat Izin · ${perm.studentName}`, parentWaPlan: null });
    }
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

  function renderLettersTable(items: LetterRecord[], emptyTitle: string, emptyDescription: string) {
    if (items.length === 0) {
      return <EmptyState title={emptyTitle} description={emptyDescription} />;
    }
    return (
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
            {items.map((l) => {
              const isIncoming = l.direction === 'MASUK';
              const final = l.status === 'DITERBITKAN' || l.status === 'DIBATALKAN';
              const showPublish = !isIncoming && !final && canSign && (l.status === 'DISETUJUI' || user!.role === 'PIMPINAN');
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
                    {l.recipient?.to && (
                      <p className="text-[11px] text-[#64748B]">
                        Kepada: {l.recipient.to}
                        {l.recipient.institution ? `, ${l.recipient.institution}` : ''}
                      </p>
                    )}
                    {isIncoming && <p className="text-[11px] text-[#64748B]">Dari: {l.requesterName}</p>}
                    {l.dispositionNote && <p className="text-[11px] text-[#0075BA]">Catatan: {l.dispositionNote}</p>}
                    {l.signer && (
                      <p className="text-[11px] text-[#64748B]">
                        Ditandatangani: {l.signer.name} ({l.signatureMode === 'TTD' ? 'TTD asli' : 'QR Code'})
                      </p>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">{formatDateWita(l.issuedAt || l.createdAt)}</td>
                  <td className="py-2.5 px-3">
                    <StatusText status={l.status} />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                      {canManageNumbering && !final && (
                        <button
                          type="button"
                          onClick={() => {
                            setNumberTarget(l);
                            setNumberInput(hasNumber(l) ? l.letterNumber : '');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#005F99] border border-[#005F99]/30 rounded-md hover:bg-sky-50"
                        >
                          <Hash className="w-3 h-3" /> {hasNumber(l) ? 'Ubah Nomor' : 'Input Nomor'}
                        </button>
                      )}
                      {canVerifyOfficial && l.status === 'DIAJUKAN' && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleStatus(l.id, 'DIVERIFIKASI')}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-[#0075BA] rounded-md hover:bg-[#005F99]"
                        >
                          Verifikasi
                        </button>
                      )}
                      {canApproveOfficial && l.status === 'DIVERIFIKASI' && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleStatus(l.id, 'DISETUJUI')}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-[#005F99] rounded-md hover:bg-[#0075BA]"
                        >
                          Setujui
                        </button>
                      )}
                      {showPublish && (
                        <button
                          type="button"
                          onClick={() => openPublish(l)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#1A9343] rounded-md hover:bg-emerald-700"
                        >
                          <FileSignature className="w-3 h-3" /> Terbitkan
                        </button>
                      )}
                      {(canVerifyOfficial || canApproveOfficial) && !final && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleStatus(l.id, 'DIBATALKAN', { dispositionNote: 'Dibatalkan oleh petugas.' })}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[#DC2626] border border-red-200 rounded-md hover:bg-red-50"
                        >
                          <XCircle className="w-3 h-3" /> Batalkan
                        </button>
                      )}
                      {!isIncoming && l.status !== 'DIBATALKAN' && (canVerifyOfficial || l.status === 'DITERBITKAN') && (
                        <button
                          type="button"
                          onClick={() => openOfficialPreview(l, 'dokumen')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#005F99] border border-[#005F99]/30 rounded-md hover:bg-sky-50"
                        >
                          <Eye className="w-3 h-3" /> {l.status === 'DITERBITKAN' ? 'Lihat' : 'Pratinjau'}
                        </button>
                      )}
                      {!isStudent && !isMudabbir && l.status === 'DITERBITKAN' && l.studentId && (
                        <button
                          type="button"
                          onClick={() => openOfficialPreview(l, 'wa_ortu')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#15803D] bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                        >
                          <MessageCircle className="w-3 h-3" /> WA Orang Tua
                        </button>
                      )}
                      {!canVerifyOfficial && l.status !== 'DITERBITKAN' && <span className="text-[11px] text-[#64748B]">Sedang diproses</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Administrasi Persuratan &amp; Perizinan</h1>
          <p className="text-xs text-[#64748B] max-w-2xl leading-relaxed">
            Layanan terpadu pengajuan Perizinan Mahasantri, penerbitan Surat Resmi &amp; Pembinaan (dilengkapi pengiriman WhatsApp ke Orang Tua), serta pengelolaan penomoran surat oleh Admin dan persetujuan/penandatanganan oleh Pimpinan &amp; Pengasuh.
          </p>
        </div>
        {activeTab === 'resmi' && canCreateOfficial && (
          <button
            type="button"
            onClick={openCreate}
            className={primaryButtonClass}
          >
            <Plus className="w-3.5 h-3.5" /> Buat / Catat Surat
          </button>
        )}
      </div>

      <TabBar<Tab> tabs={availableTabs} value={activeTab} onChange={setTab} />

      {activeTab === 'perizinan' && <PermissionsPage embedded />}

      {activeTab === 'resmi' && !isMudabbir && (
        <div className="space-y-4">
          {isStudent && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3 text-xs text-[#334155]">
              <Info className="w-4 h-4 text-[#005F99] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Informasi Persuratan Mahasantri:</strong> Pengajuan mandiri mahasantri hanya terbatas pada <strong>Perizinan</strong> (pada tab <em>Perizinan Mahasantri</em>). Surat Resmi &amp; Pembinaan diterbitkan oleh Ma’had atas persetujuan Pimpinan, dan surat yang ditujukan kepada Anda dapat dilihat/diunduh di sini setelah diterbitkan.
              </p>
            </div>
          )}

          {!isStudent && (
            <div className="flex flex-wrap gap-2">
              {(['ALL', 'PERINGATAN', 'KIP_EVALUASI', 'PEMBINAAN_LAINNYA', 'MASUK'] as GroupFilter[]).map((g) => (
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

          {renderLettersTable(
            resmiLetters,
            'Belum ada surat resmi',
            'Tidak ada surat resmi atau pembinaan pada klasifikasi ini.'
          )}
        </div>
      )}

      {activeTab === 'izin' && !isMudabbir && (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#1E293B]">Penomoran Surat Izin Ma’had (Dikelola Admin)</h2>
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
            {numberingForm && canManageNumbering && (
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
            <EmptyState title="Belum ada Surat Izin terbit" description="Surat Izin terbit otomatis saat izin lebih dari 24 jam disetujui di tab Perizinan Mahasantri." />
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

      {/* Pratinjau surat & Tab Kirim WhatsApp Orang Tua */}
      <Modal
        open={Boolean(preview)}
        title={preview?.doc.isDraft ? 'Pratinjau Draf Surat' : 'Dokumen Surat Elektronik'}
        subtitle={preview?.heading}
        onClose={() => setPreview(null)}
        maxWidth="max-w-2xl"
      >
        {preview && (
          <div className="space-y-4">
            {preview.parentWaPlan && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit" role="tablist" aria-label="Tampilan Dokumen Surat">
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === 'dokumen'}
                  onClick={() => setPreviewTab('dokumen')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 ${
                    previewTab === 'dokumen' ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B] hover:text-[#1E293B]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" /> Pratinjau Dokumen
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === 'wa_ortu'}
                  onClick={() => setPreviewTab('wa_ortu')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 ${
                    previewTab === 'wa_ortu' ? 'bg-white text-[#15803D] shadow-sm' : 'text-[#64748B] hover:text-[#1E293B]'
                  }`}
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Kirim WhatsApp Orang Tua
                </button>
              </div>
            )}

            {previewTab === 'wa_ortu' && preview.parentWaPlan ? (
              <ParentWhatsAppRecipientsPanel plan={preview.parentWaPlan} />
            ) : (
              <>
                <div className="flex items-center justify-end">
                  <button type="button" onClick={() => void handleDownload(preview.doc, preview.fileName)} className={primaryButtonClass}>
                    <Download className="w-3.5 h-3.5" /> {preview.doc.isDraft ? 'Unduh Draf PDF' : 'Unduh PDF'}
                  </button>
                </div>
                <LetterDocumentView doc={preview.doc} inst={inst} />
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Modal otomatis Kirim WA Orang Tua setelah surat pembinaan diterbitkan */}
      <ParentWhatsAppNotifyModal plan={postPublishWaPlan} onClose={() => setPostPublishWaPlan(null)} />

      {/* Input/ubah nomor surat (Khusus Admin) */}
      <Modal open={Boolean(numberTarget)} title="Input Nomor Surat Resmi" subtitle={numberTarget?.type} onClose={() => setNumberTarget(null)} maxWidth="max-w-md">
        {numberTarget && (
          <form onSubmit={handleSaveLetterNumber} className="space-y-4 text-xs">
            <Field label="Nomor surat dari Kampus" hint="Penomoran surat resmi dikelola dan diisi oleh Admin sebelum diterbitkan Pimpinan/Pengasuh.">
              <input
                required
                minLength={3}
                value={numberInput}
                onChange={(e) => setNumberInput(e.target.value)}
                placeholder="Contoh: B-123/Un.23/UPT.MA/PP.00.9/12/2026"
                className={`${inputClass} font-mono`}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setNumberTarget(null)} className="px-4 py-2 border border-slate-200 rounded-lg">
                Batal
              </button>
              <button type="submit" disabled={submitting} className={primaryButtonClass}>
                <Save className="w-3.5 h-3.5" /> Simpan Nomor
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Terbitkan surat resmi (Pimpinan / Pengasuh senior) */}
      <Modal open={Boolean(publishTarget)} title="Terbitkan Surat Resmi" subtitle={publishTarget?.type} onClose={() => setPublishTarget(null)}>
        {publishTarget && (
          <form onSubmit={handlePublish} className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <p className="text-[11px] font-medium text-[#64748B]">Nomor Surat Resmi (Diinput Admin)</p>
              {hasNumber(publishTarget) ? (
                <p className="font-mono font-bold text-[#005F99]">{publishTarget.letterNumber}</p>
              ) : (
                <p className="text-[#DC2626] font-semibold">
                  Belum bernomor. Minta akun Admin Operator/Super Admin untuk menginput nomor surat terlebih dahulu sebelum diterbitkan.
                </p>
              )}
            </div>
            <SignatureModePicker user={user} value={publishForm.signatureMode} onChange={(signatureMode) => setPublishForm({ signatureMode })} />
            <p className="text-[11px] text-[#64748B]">
              Surat akan ditandatangani atas nama <strong>{user.fullName}</strong>.
              {publishTarget.studentId && ' Setelah terbit, jendela kirim WhatsApp ke orang tua mahasantri akan langsung terbuka.'}
              {getOfficialLetterType(publishTarget.type)?.notifyAllStaff && ' Semua pengurus dan mahasantri yang bersangkutan juga menerima pemberitahuan di aplikasi.'}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPublishTarget(null)} className="px-4 py-2 border border-slate-200 rounded-lg">
                Batal
              </button>
              <button type="submit" disabled={submitting || !hasNumber(publishTarget)} className={primaryButtonClass}>
                <FileText className="w-3.5 h-3.5" /> Terbitkan Surat
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Buat surat (Staff berwenang saja) */}
      <Modal
        open={createOpen}
        title="Buat / Catat Surat Resmi & Pembinaan"
        onClose={() => setCreateOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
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
              <Field label="Jenis / perihal surat resmi">
                <select value={form.type} onChange={(e) => applyType(e.target.value)} className={inputClass}>
                  {OFFICIAL_GROUP_ORDER.map((g) => {
                    const items = OFFICIAL_LETTER_TYPES.filter((t) => t.group === g);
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

              {catalog?.requiresStudent && (
                <Field label="Mahasantri yang bersangkutan">
                  <StudentSelect students={dataset.students} value={form.studentId} onChange={(id) => applyType(form.type, id)} />
                </Field>
              )}

              {catalog?.layout === 'DINAS' && (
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

              <Field label="Perihal">
                <input
                  required
                  minLength={5}
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="Ringkas perihal surat"
                  className={inputClass}
                />
              </Field>

              <Field label="Isi surat" hint="Kerangka isi terisi otomatis sesuai jenis surat; sesuaikan seperlunya.">
                <textarea rows={7} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value, bodyEdited: true })} className={`${inputClass} leading-relaxed`} />
              </Field>
              <div className={`grid grid-cols-1 ${canManageNumbering ? 'sm:grid-cols-[1fr_2fr]' : ''} gap-3`}>
                <Field label="Lampiran">
                  <input value={form.attachmentNote} onChange={(e) => setForm({ ...form, attachmentNote: e.target.value })} placeholder="-" className={inputClass} />
                </Field>
                {canManageNumbering && (
                  <Field label="Nomor surat dari Kampus (opsional saat draf)" hint="Dapat diisi langsung oleh Admin atau menyusul sebelum diterbitkan.">
                    <input value={form.letterNumber} onChange={(e) => setForm({ ...form, letterNumber: e.target.value })} placeholder="Contoh: B-123/Un.23/UPT.MA/PP.00.9/12/2026" className={`${inputClass} font-mono`} />
                  </Field>
                )}
              </div>
              {catalog?.requiresStudent && !selectedStudent && <p className="text-[11px] text-[#B45309]">Pilih mahasantri terlebih dahulu.</p>}
            </>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || (form.direction !== 'MASUK' && Boolean(catalog?.requiresStudent) && !selectedStudent)}
              className={primaryButtonClass}
            >
              Simpan Surat
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
