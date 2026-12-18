import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  MessageCircle,
  Plus,
  Upload,
  XCircle,
} from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { ParentWhatsAppNotifyModal } from '../components/ParentWhatsAppNotifyModal';
import { formatDateTimeWita, formatDateWita, formatYmdWita } from '../lib/domainLogic';
import { buildParentWaRecipientsFromStudent, type ParentCoachingWaPlan } from '../lib/whatsapp';
import { isSeniorPengasuh } from '../lib/staffRoles';
import {
  ACHIEVEMENT_FIELD_OPTIONS,
  ACHIEVEMENT_LEVEL_OPTIONS,
  formatAchievementLevel,
  validateAchievementEvidenceAttachment,
} from '../lib/finalExam';
import type { Achievement, AchievementLevel, ViolationRecord } from '../types/simahad';

interface EvidenceUploadState {
  fileName: string;
  mimeType: string;
  dataUrl: string;
}

function readEvidenceFile(file: File): Promise<EvidenceUploadState> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const check = validateAchievementEvidenceAttachment({
        fileName: file.name,
        mimeType: file.type,
        dataUrl,
      });
      if (!check.ok) {
        reject(new Error(check.error || 'Dokumen bukti tidak valid.'));
        return;
      }
      resolve({
        fileName: check.fileName,
        mimeType: check.mimeType,
        dataUrl: check.dataUrl,
      });
    };
    reader.onerror = () => reject(new Error('Gagal membaca dokumen bukti.'));
    reader.readAsDataURL(file);
  });
}

function verificationTone(status?: string): 'success' | 'warning' | 'danger' {
  if (status === 'DITOLAK') return 'danger';
  if (status === 'MENUNGGU_VERIFIKASI') return 'warning';
  return 'success';
}

function verificationLabel(status?: string): string {
  if (status === 'DITOLAK') return 'Ditolak';
  if (status === 'MENUNGGU_VERIFIKASI') return 'Menunggu Verifikasi';
  return 'Terverifikasi';
}

export default function DisciplinePage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const isMahasantri = user?.role === 'MAHASANTRI';
  const [tab, setTab] = useState<'PELANGGARAN' | 'PRESTASI' | 'PRESTASI_PRIBADI' | 'TATIB'>('PELANGGARAN');
  const [achStatusFilter, setAchStatusFilter] = useState<'ALL' | 'MENUNGGU_VERIFIKASI' | 'TERVERIFIKASI' | 'DITOLAK'>('ALL');
  const [addVioOpen, setAddVioOpen] = useState(false);
  const [addAchOpen, setAddAchOpen] = useState(false);
  const [followUpVio, setFollowUpVio] = useState<ViolationRecord | null>(null);
  const [previewEvidence, setPreviewEvidence] = useState<Achievement | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<Achievement | null>(null);
  const [verifyNote, setVerifyNote] = useState('');

  const [vioForm, setVioForm] = useState({ studentId: '', ruleId: '', chronology: '' });
  const [achForm, setAchForm] = useState({
    studentId: '',
    title: '',
    category: ACHIEVEMENT_FIELD_OPTIONS[0] as string,
    customCategory: '',
    level: 'MAHAD' as AchievementLevel,
    customLevel: '',
    rank: '',
    date: new Date().toISOString().slice(0, 10),
    description: '',
  });
  const [achEvidence, setAchEvidence] = useState<EvidenceUploadState | null>(null);

  // Self-submission form for Mahasantri
  const [selfForm, setSelfForm] = useState({
    title: '',
    category: ACHIEVEMENT_FIELD_OPTIONS[0] as string,
    customCategory: '',
    level: 'KAMPUS' as AchievementLevel,
    customLevel: '',
    rank: '',
    date: new Date().toISOString().slice(0, 10),
    description: '',
  });
  const [selfEvidence, setSelfEvidence] = useState<EvidenceUploadState | null>(null);

  const [followForm, setFollowForm] = useState({ studentClarification: '', followUpDecision: '', status: 'PEMBINAAN' });
  const [submitting, setSubmitting] = useState(false);
  const [waPlan, setWaPlan] = useState<ParentCoachingWaPlan | null>(null);

  const pendingAchievementsCount = useMemo(
    () => (dataset?.achievements ?? []).filter((a) => a.verificationStatus === 'MENUNGGU_VERIFIKASI').length,
    [dataset?.achievements]
  );

  const filteredAchievements = useMemo(() => {
    const list = dataset?.achievements ?? [];
    if (achStatusFilter === 'ALL') return list;
    return list.filter((a) => (a.verificationStatus || 'TERVERIFIKASI') === achStatusFilter);
  }, [dataset?.achievements, achStatusFilter]);

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const canRecordViolation = ['PENGASUH', 'PIMPINAN', 'MUDABBIR'].includes(user.role);
  const canRecordAchievement = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'PIMPINAN', 'MUDABBIR'].includes(user.role);
  const canVerifyAchievement = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH'].includes(user.role);
  const canDecide = user.role === 'PIMPINAN' || isSeniorPengasuh(user);
  const canNotifyParents = user.role === 'PIMPINAN' || user.role === 'PENGASUH';

  function openWaForViolation(v: ViolationRecord) {
    const stu = dataset!.students.find((s) => s.id === v.studentId);
    if (!stu) {
      pushToast('error', 'Data kontak orang tua mahasantri tidak ditemukan.');
      return;
    }
    const rule = dataset!.disciplineRules.find((r) => r.id === v.ruleId);
    setWaPlan({
      category: 'KEDISIPLINAN',
      studentId: stu.id,
      studentName: stu.fullName,
      nim: stu.nim,
      actorName: user!.fullName,
      actorRoleLabel: user!.roleLabel,
      title: `Catatan Kedisiplinan (${v.ruleTitle}) — ${v.status}`,
      note: v.chronology,
      recommendation: v.followUpDecision || rule?.guidanceNote || '',
      dateLabel: formatDateTimeWita(v.createdAt),
      recipients: buildParentWaRecipientsFromStudent(stu),
    });
  }

  function openWaForAchievement(a: Achievement) {
    const stu = dataset!.students.find((s) => s.id === a.studentId);
    if (!stu) {
      pushToast('error', 'Data kontak orang tua mahasantri tidak ditemukan.');
      return;
    }
    setWaPlan({
      category: 'PRESTASI',
      studentId: stu.id,
      studentName: stu.fullName,
      nim: stu.nim,
      actorName: user!.fullName,
      actorRoleLabel: user!.roleLabel,
      title: `${a.title} (${a.category} — Tingkat ${formatAchievementLevel(a.level, a.customLevel)})`,
      note: a.description || `Ananda meraih prestasi ${a.title}.`,
      dateLabel: a.date,
      recipients: buildParentWaRecipientsFromStudent(stu),
    });
  }

  async function handleRecordViolation(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ violation: ViolationRecord; parentWhatsapp?: ParentCoachingWaPlan | null }>(
        '/api/discipline/violations',
        { method: 'POST', body: JSON.stringify(vioForm) }
      );
      await refreshState();
      setAddVioOpen(false);
      setVioForm({ studentId: '', ruleId: '', chronology: '' });
      pushToast('success', 'Catatan kedisiplinan berhasil direkam untuk proses klarifikasi & pembinaan.');
      if (res.parentWhatsapp) {
        setWaPlan(res.parentWhatsapp);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan catatan.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!followUpVio) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ violation: ViolationRecord; parentWhatsapp?: ParentCoachingWaPlan | null }>(
        `/api/discipline/violations/${followUpVio.id}/followup`,
        {
          method: 'POST',
          body: JSON.stringify(followForm),
        }
      );
      await refreshState();
      setFollowUpVio(null);
      pushToast('success', 'Keputusan tindak lanjut pembinaan resmi ditetapkan.');
      if (res.parentWhatsapp) {
        setWaPlan(res.parentWhatsapp);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menetapkan tindak lanjut.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFileSelect(
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<EvidenceUploadState | null>>
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await readEvidenceFile(file);
      setter(parsed);
      pushToast('success', `Dokumen bukti "${parsed.fileName}" siap dilampirkan.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'File bukti tidak didukung.');
    }
  }

  async function handleRecordAchievement(e: React.FormEvent) {
    e.preventDefault();
    const resolvedCategory =
      achForm.category === 'Lainnya' ? achForm.customCategory.trim() || 'Lainnya' : achForm.category;
    if (achForm.level === 'LAINNYA' && achForm.customLevel.trim().length < 2) {
      pushToast('error', 'Isi tingkat prestasi manual terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ achievement: Achievement; parentWhatsapp?: ParentCoachingWaPlan | null }>(
        '/api/discipline/achievements',
        {
          method: 'POST',
          body: JSON.stringify({
            studentId: achForm.studentId,
            title: achForm.title.trim(),
            category: resolvedCategory,
            level: achForm.level,
            customLevel: achForm.level === 'LAINNYA' ? achForm.customLevel.trim() : undefined,
            rank: achForm.rank.trim() || undefined,
            date: achForm.date,
            description: achForm.description.trim(),
            evidenceFileName: achEvidence?.fileName,
            evidenceMimeType: achEvidence?.mimeType,
            evidenceDataUrl: achEvidence?.dataUrl,
          }),
        }
      );
      await refreshState();
      setAddAchOpen(false);
      setAchForm({
        studentId: '',
        title: '',
        category: ACHIEVEMENT_FIELD_OPTIONS[0],
        customCategory: '',
        level: 'MAHAD',
        customLevel: '',
        rank: '',
        date: new Date().toISOString().slice(0, 10),
        description: '',
      });
      setAchEvidence(null);
      pushToast('success', 'Catatan prestasi mahasantri berhasil ditambahkan.');
      if (res.parentWhatsapp) {
        setWaPlan(res.parentWhatsapp);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mencatat prestasi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSelfSubmitAchievement(e: React.FormEvent) {
    e.preventDefault();
    const resolvedCategory =
      selfForm.category === 'Lainnya' ? selfForm.customCategory.trim() || 'Lainnya' : selfForm.category;
    if (selfForm.level === 'LAINNYA' && selfForm.customLevel.trim().length < 2) {
      pushToast('error', 'Mohon isi tingkat prestasi manual jika memilih opsi Lainnya.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/discipline/achievements', {
        method: 'POST',
        body: JSON.stringify({
          title: selfForm.title.trim(),
          category: resolvedCategory,
          level: selfForm.level,
          customLevel: selfForm.level === 'LAINNYA' ? selfForm.customLevel.trim() : undefined,
          rank: selfForm.rank.trim() || undefined,
          date: selfForm.date,
          description: selfForm.description.trim(),
          evidenceFileName: selfEvidence?.fileName,
          evidenceMimeType: selfEvidence?.mimeType,
          evidenceDataUrl: selfEvidence?.dataUrl,
        }),
      });
      await refreshState();
      setSelfForm({
        title: '',
        category: ACHIEVEMENT_FIELD_OPTIONS[0],
        customCategory: '',
        level: 'KAMPUS',
        customLevel: '',
        rank: '',
        date: new Date().toISOString().slice(0, 10),
        description: '',
      });
      setSelfEvidence(null);
      pushToast('success', 'Ajuan prestasi pribadi berhasil dikirim dan menunggu verifikasi Pengasuh/Admin.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengirim ajuan prestasi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyAchievement(decision: 'TERVERIFIKASI' | 'DITOLAK') {
    if (!verifyTarget) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/discipline/achievements/${verifyTarget.id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ decision, note: verifyNote.trim() }),
      });
      await refreshState();
      setVerifyTarget(null);
      setVerifyNote('');
      pushToast(
        'success',
        decision === 'TERVERIFIKASI'
          ? 'Prestasi mahasantri resmi diverifikasi.'
          : 'Ajuan prestasi ditolak beserta catatan perbaikan.'
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memverifikasi prestasi.');
    } finally {
      setSubmitting(false);
    }
  }

  const tabItems = [
    { id: 'PELANGGARAN' as const, label: `Catatan Kedisiplinan (${dataset.violationRecords.length})` },
    {
      id: 'PRESTASI' as const,
      label: `Prestasi & Penghargaan (${dataset.achievements.length})${
        canVerifyAchievement && pendingAchievementsCount > 0 ? ` · ${pendingAchievementsCount} Baru` : ''
      }`,
    },
    ...(isMahasantri ? [{ id: 'PRESTASI_PRIBADI' as const, label: 'Isi Prestasi Pribadi' }] : []),
    { id: 'TATIB' as const, label: `Master Tata Tertib (${dataset.disciplineRules.length})` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Kedisiplinan Edukatif &amp; Prestasi</h1>
          <p className="text-xs text-[#64748B]">
            {isMahasantri
              ? 'Pantau catatan pembinaan kedisiplinan Anda dan ajukan portofolio prestasi pribadi lengkap dengan dokumen bukti untuk diverifikasi Ma’had.'
              : 'Sanksi tidak pernah dijatuhkan otomatis oleh algoritma; seluruh tindak lanjut dan verifikasi prestasi ditetapkan petugas berwenang.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isMahasantri && tab !== 'PRESTASI_PRIBADI' && (
            <button
              type="button"
              onClick={() => setTab('PRESTASI_PRIBADI')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#093F69] rounded-lg hover:bg-[#073153] whitespace-nowrap"
            >
              <Award className="w-3.5 h-3.5" /> Ajukan Prestasi Pribadi
            </button>
          )}
          {canRecordAchievement && (
            <button
              type="button"
              onClick={() => setAddAchOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/30 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Award className="w-3.5 h-3.5" /> Catat Prestasi
            </button>
          )}
          {canRecordViolation && (
            <button
              type="button"
              onClick={() => setAddVioOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Catat Kejadian
            </button>
          )}
        </div>
      </div>

      <div role="tablist" aria-label="Tab Kedisiplinan dan Prestasi" className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {tabItems.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === t.id ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'PELANGGARAN' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#64748B]">
                <th className="py-2.5 px-3">Tanggal</th>
                <th className="py-2.5 px-3">Mahasantri</th>
                <th className="py-2.5 px-3">Pelanggaran &amp; Bobot</th>
                <th className="py-2.5 px-3">Kronologi &amp; Tindak Lanjut</th>
                <th className="py-2.5 px-3">Status</th>
                {canDecide && <th className="py-2.5 px-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.violationRecords.length === 0 ? (
                <tr>
                  <td colSpan={canDecide ? 6 : 5} className="py-8 text-center text-slate-500">
                    Tidak ada catatan pelanggaran kedisiplinan.
                  </td>
                </tr>
              ) : (
                dataset.violationRecords.map((v) => (
                  <tr key={v.id}>
                    <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">{formatDateWita(v.createdAt)}</td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-[#1E293B]">{v.studentName}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">{v.nim}</p>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-medium text-[#1E293B]">{v.ruleTitle}</p>
                      <p className="text-[11px] text-[#64748B] tabular-nums">
                        Kategori {v.category} · Indikator {v.points} poin
                      </p>
                    </td>
                    <td className="py-2.5 px-3 max-w-xs">
                      <p className="text-[#1E293B]">{v.chronology}</p>
                      {v.followUpDecision && (
                        <p className="text-[11px] text-[#0075BA] mt-1">
                          Keputusan ({v.decidedBy}): {v.followUpDecision}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-3"><StatusText status={v.status} /></td>
                    {canDecide && (
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canNotifyParents && (
                            <button
                              type="button"
                              onClick={() => openWaForViolation(v)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-[#15803D] whitespace-nowrap"
                            >
                              <MessageCircle className="w-3.5 h-3.5" /> WA Ortu
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setFollowUpVio(v);
                              setFollowForm({
                                studentClarification: v.studentClarification || '',
                                followUpDecision: v.followUpDecision || '',
                                status: v.status === 'DILAPORKAN' ? 'PEMBINAAN' : v.status,
                              });
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-[#005F99] border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                          >
                            Tindak Lanjut
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'PRESTASI' && (
        <div className="space-y-4">
          {canVerifyAchievement && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-4 py-3">
              <p className="text-xs text-slate-600">
                Filter status verifikasi prestasi ({filteredAchievements.length} catatan):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {([
                  { id: 'ALL', label: 'Semua' },
                  { id: 'MENUNGGU_VERIFIKASI', label: `Menunggu Verifikasi (${pendingAchievementsCount})` },
                  { id: 'TERVERIFIKASI', label: 'Terverifikasi' },
                  { id: 'DITOLAK', label: 'Ditolak' },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAchStatusFilter(f.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition ${
                      achStatusFilter === f.id
                        ? 'bg-[#093F69] text-white border-[#093F69]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredAchievements.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Belum ada catatan prestasi pada filter ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredAchievements.map((a) => {
                const status = a.verificationStatus || 'TERVERIFIKASI';
                return (
                  <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2 text-xs">
                        <span className="text-[#64748B]">
                          {a.category} · Tingkat{' '}
                          <strong className="text-slate-700">
                            {formatAchievementLevel(a.level, a.customLevel)}
                          </strong>
                        </span>
                        <StatusText
                          status={status}
                          label={verificationLabel(status)}
                          tone={verificationTone(status)}
                        />
                      </div>

                      <h3 className="text-sm font-bold text-[#093F69]">
                        {a.title}
                        {a.rank ? <span className="text-[#007B4B]"> — {a.rank}</span> : null}
                      </h3>

                      <div className="flex items-center justify-between text-xs">
                        <p className="font-semibold text-[#0075BA]">
                          {a.studentName} <span className="font-mono text-[#64748B]">({a.nim})</span>
                        </p>
                        <span className="tabular-nums text-slate-500">{formatYmdWita(a.date)}</span>
                      </div>

                      {a.description ? (
                        <p className="text-xs text-[#64748B] leading-relaxed">{a.description}</p>
                      ) : null}

                      {a.submittedByRole === 'MAHASANTRI' ? (
                        <p className="text-[11px] text-slate-500">
                          Diajukan mandiri oleh Mahasantri
                          {a.verifiedByName ? ` · Diverifikasi oleh ${a.verifiedByName}` : ''}
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-500">Dicatat oleh {a.recordedBy}</p>
                      )}

                      {a.verificationNote ? (
                        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                          Catatan Verifikasi: {a.verificationNote}
                        </p>
                      ) : null}
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        {a.evidenceDataUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewEvidence(a)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#093F69] bg-slate-100 rounded-lg hover:bg-slate-200"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Lihat Bukti ({a.evidenceFileName ? a.evidenceFileName.slice(0, 20) : 'Dokumen'})
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Tanpa lampiran bukti</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {canVerifyAchievement && status === 'MENUNGGU_VERIFIKASI' && (
                          <button
                            type="button"
                            onClick={() => {
                              setVerifyTarget(a);
                              setVerifyNote('');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#093F69] rounded-lg hover:bg-[#073153]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Verifikasi
                          </button>
                        )}
                        {canNotifyParents && status === 'TERVERIFIKASI' && (
                          <button
                            type="button"
                            onClick={() => openWaForAchievement(a)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-[#15803D]"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> Kabari Orang Tua (WA)
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB PRESTASI PRIBADI (KHUSUS MAHASANTRI) */}
      {tab === 'PRESTASI_PRIBADI' && isMahasantri && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSelfSubmitAchievement}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 text-xs"
          >
            <div>
              <h2 className="text-base font-bold text-[#093F69]">Formulir Pengisian Prestasi Pribadi</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Laporkan prestasi akademik, keagamaan, bahasa, seni, olahraga, maupun organisasi yang Anda raih selama pembinaan. Ajuan akan diverifikasi oleh Pengasuh/Admin.
              </p>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Jenis Prestasi / Penghargaan <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={selfForm.title}
                onChange={(e) => setSelfForm({ ...selfForm, title: e.target.value })}
                placeholder="Contoh: Musabaqah Tilawatil Qur’an (MTQ) Cabang 10 Juz / Lomba Debat Bahasa Arab"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Bidang Prestasi <span className="text-rose-600">*</span>
                </label>
                <select
                  value={selfForm.category}
                  onChange={(e) => setSelfForm({ ...selfForm, category: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                >
                  {ACHIEVEMENT_FIELD_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {selfForm.category === 'Lainnya' && (
                  <input
                    type="text"
                    required
                    value={selfForm.customCategory}
                    onChange={(e) => setSelfForm({ ...selfForm, customCategory: e.target.value })}
                    placeholder="Tulis bidang prestasi..."
                    className="w-full mt-2 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tingkat Prestasi <span className="text-rose-600">*</span>
                </label>
                <select
                  value={selfForm.level}
                  onChange={(e) =>
                    setSelfForm({ ...selfForm, level: e.target.value as AchievementLevel })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                >
                  {ACHIEVEMENT_LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {selfForm.level === 'LAINNYA' && (
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={selfForm.customLevel}
                    onChange={(e) => setSelfForm({ ...selfForm, customLevel: e.target.value })}
                    placeholder="Isi tingkat secara manual (mis. Kecamatan / Antar Pondok)"
                    className="w-full mt-2 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Juara / Peringkat <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={selfForm.rank}
                  onChange={(e) => setSelfForm({ ...selfForm, rank: e.target.value })}
                  placeholder="Contoh: Juara 1 / Harapan 2 / Finalis / Terbaik"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal Prestasi</label>
                <input
                  type="date"
                  required
                  value={selfForm.date}
                  onChange={(e) => setSelfForm({ ...selfForm, date: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Unggah Dokumen Bukti (Sertifikat / Piagam / Foto Piala)
              </label>
              <div className="border border-dashed border-slate-300 rounded-lg p-3.5 bg-slate-50/70">
                {selfEvidence ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-slate-800 min-w-0">
                      <FileText className="w-4 h-4 text-[#0076BA] shrink-0" />
                      <span className="truncate font-medium">{selfEvidence.fileName}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelfEvidence(null)}
                      className="text-xs font-semibold text-rose-600 hover:underline shrink-0"
                    >
                      Hapus
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 cursor-pointer text-slate-600 hover:text-[#093F69] py-1">
                    <Upload className="w-4 h-4" />
                    <span className="font-medium">Pilih file PDF, JPG, PNG, atau WEBP (maks. 2 MB)</span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => handleFileSelect(e, setSelfEvidence)}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Keterangan Tambahan</label>
              <textarea
                rows={3}
                value={selfForm.description}
                onChange={(e) => setSelfForm({ ...selfForm, description: e.target.value })}
                placeholder="Nama penyelenggara, lokasi kegiatan, atau keterangan lain yang relevan..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#093F69] text-white text-sm font-semibold hover:bg-[#073153] disabled:opacity-60"
              >
                <Award className="w-4 h-4" />
                {submitting ? 'Mengirim...' : 'Kirim Prestasi untuk Verifikasi'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#093F69]">
              Riwayat Prestasi Anda ({dataset.achievements.length})
            </h3>
            {dataset.achievements.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                Belum ada prestasi yang tercatat. Gunakan formulir di samping untuk menambahkan prestasi pribadi Anda.
              </p>
            ) : (
              <div className="space-y-3">
                {dataset.achievements.map((a) => {
                  const status = a.verificationStatus || 'TERVERIFIKASI';
                  return (
                    <div key={a.id} className="border border-slate-200 rounded-lg p-3.5 space-y-1.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-[#093F69]">
                          {a.title}
                          {a.rank ? <span className="text-[#007B4B]"> ({a.rank})</span> : null}
                        </p>
                        <StatusText
                          status={status}
                          label={verificationLabel(status)}
                          tone={verificationTone(status)}
                        />
                      </div>
                      <p className="text-slate-600">
                        {a.category} · Tingkat {formatAchievementLevel(a.level, a.customLevel)} · {formatYmdWita(a.date)}
                      </p>
                      {a.verificationNote ? (
                        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                          Catatan: {a.verificationNote}
                        </p>
                      ) : null}
                      {a.evidenceDataUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewEvidence(a)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0076BA] hover:underline pt-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> Lihat Dokumen Bukti
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'TATIB' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#64748B]">
                <th className="py-2.5 px-3">Kode</th>
                <th className="py-2.5 px-3">Kategori</th>
                <th className="py-2.5 px-3">Butir Tata Tertib</th>
                <th className="py-2.5 px-3">Bobot Indikator</th>
                <th className="py-2.5 px-3">Pedoman Pembinaan Edukatif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.disciplineRules.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-3 font-mono font-semibold">{r.code}</td>
                  <td className="py-2.5 px-3"><StatusText status={r.category} /></td>
                  <td className="py-2.5 px-3 font-medium text-[#1E293B]">{r.title}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums">{r.points} poin</td>
                  <td className="py-2.5 px-3 text-[#64748B]">{r.guidanceNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Catat Kejadian */}
      <Modal open={addVioOpen} title="Catat Kejadian Kedisiplinan" onClose={() => setAddVioOpen(false)}>
        <form onSubmit={handleRecordViolation} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Mahasantri</label>
            <select
              required
              value={vioForm.studentId}
              onChange={(e) => setVioForm({ ...vioForm, studentId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">-- Pilih Mahasantri --</option>
              {dataset.students.map((s) => (
                <option key={s.id} value={s.id}>{s.nim} — {s.fullName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Butir Tata Tertib</label>
            <select
              required
              value={vioForm.ruleId}
              onChange={(e) => setVioForm({ ...vioForm, ruleId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">-- Pilih Tata Tertib --</option>
              {dataset.disciplineRules.map((r) => (
                <option key={r.id} value={r.id}>{r.code} — {r.title} ({r.points} poin)</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Kronologi Kejadian</label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={vioForm.chronology}
              onChange={(e) => setVioForm({ ...vioForm, chronology: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddVioOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">Simpan Catatan</button>
          </div>
        </form>
      </Modal>

      {/* Modal Tindak Lanjut */}
      <Modal open={Boolean(followUpVio)} title="Klarifikasi & Keputusan Pembinaan" onClose={() => setFollowUpVio(null)}>
        <form onSubmit={handleFollowUp} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Klarifikasi Mahasantri</label>
            <textarea
              rows={2}
              value={followForm.studentClarification}
              onChange={(e) => setFollowForm({ ...followForm, studentClarification: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Keputusan Tindak Lanjut Pembinaan (Oleh Petugas Berwenang)</label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={followForm.followUpDecision}
              onChange={(e) => setFollowForm({ ...followForm, followUpDecision: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Status Penyelesaian</label>
            <select
              value={followForm.status}
              onChange={(e) => setFollowForm({ ...followForm, status: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="KLARIFIKASI">KLARIFIKASI</option>
              <option value="PEMBINAAN">PEMBINAAN</option>
              <option value="SELESAI">SELESAI</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFollowUpVio(null)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">Tetapkan Keputusan</button>
          </div>
        </form>
      </Modal>

      {/* Modal Catat Prestasi oleh Pengurus */}
      <Modal open={addAchOpen} title="Catat Penghargaan & Prestasi Mahasantri" onClose={() => setAddAchOpen(false)}>
        <form onSubmit={handleRecordAchievement} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Mahasantri</label>
            <select
              required
              value={achForm.studentId}
              onChange={(e) => setAchForm({ ...achForm, studentId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">-- Pilih Mahasantri --</option>
              {dataset.students.map((s) => (
                <option key={s.id} value={s.id}>{s.nim} — {s.fullName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Jenis / Judul Prestasi</label>
            <input
              type="text"
              required
              minLength={3}
              value={achForm.title}
              onChange={(e) => setAchForm({ ...achForm, title: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Bidang</label>
              <select
                value={achForm.category}
                onChange={(e) => setAchForm({ ...achForm, category: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {ACHIEVEMENT_FIELD_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
              {achForm.category === 'Lainnya' && (
                <input
                  type="text"
                  required
                  value={achForm.customCategory}
                  onChange={(e) => setAchForm({ ...achForm, customCategory: e.target.value })}
                  placeholder="Bidang lainnya..."
                  className="w-full mt-1.5 px-3 py-1.5 border border-slate-300 rounded-lg"
                />
              )}
            </div>
            <div>
              <label className="block font-medium mb-1">Tingkat</label>
              <select
                value={achForm.level}
                onChange={(e) => setAchForm({ ...achForm, level: e.target.value as AchievementLevel })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {ACHIEVEMENT_LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              {achForm.level === 'LAINNYA' && (
                <input
                  type="text"
                  required
                  value={achForm.customLevel}
                  onChange={(e) => setAchForm({ ...achForm, customLevel: e.target.value })}
                  placeholder="Isi tingkat manual..."
                  className="w-full mt-1.5 px-3 py-1.5 border border-slate-300 rounded-lg"
                />
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Juara / Peringkat</label>
              <input
                type="text"
                value={achForm.rank}
                onChange={(e) => setAchForm({ ...achForm, rank: e.target.value })}
                placeholder="Juara 1 / Harapan 2"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Tanggal</label>
              <input
                type="date"
                value={achForm.date}
                onChange={(e) => setAchForm({ ...achForm, date: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Dokumen Bukti (Opsional — PDF/Gambar maks. 2 MB)</label>
            <div className="border border-dashed border-slate-300 rounded-lg p-2.5 bg-slate-50">
              {achEvidence ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-slate-800">{achEvidence.fileName}</span>
                  <button type="button" onClick={() => setAchEvidence(null)} className="text-rose-600 font-semibold">
                    Hapus
                  </button>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-1.5 cursor-pointer text-slate-600">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Unggah Sertifikat / Foto</span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={(e) => handleFileSelect(e, setAchEvidence)}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Keterangan</label>
            <textarea
              rows={2}
              value={achForm.description}
              onChange={(e) => setAchForm({ ...achForm, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddAchOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">Simpan Prestasi</button>
          </div>
        </form>
      </Modal>

      {/* Modal Verifikasi Prestasi Mahasantri */}
      <Modal
        open={Boolean(verifyTarget)}
        title="Verifikasi Ajuan Prestasi Mahasantri"
        onClose={() => setVerifyTarget(null)}
      >
        {verifyTarget && (
          <div className="space-y-4 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1">
              <p className="font-bold text-sm text-[#093F69]">
                {verifyTarget.title}
                {verifyTarget.rank ? ` — ${verifyTarget.rank}` : ''}
              </p>
              <p className="text-slate-700 font-medium">
                {verifyTarget.studentName} ({verifyTarget.nim})
              </p>
              <p className="text-slate-600">
                Bidang: {verifyTarget.category} · Tingkat:{' '}
                {formatAchievementLevel(verifyTarget.level, verifyTarget.customLevel)} · {formatYmdWita(verifyTarget.date)}
              </p>
              {verifyTarget.description ? (
                <p className="text-slate-600 pt-1">{verifyTarget.description}</p>
              ) : null}
              {verifyTarget.evidenceDataUrl ? (
                <button
                  type="button"
                  onClick={() => setPreviewEvidence(verifyTarget)}
                  className="inline-flex items-center gap-1 text-[#0076BA] font-semibold hover:underline pt-1"
                >
                  <Eye className="w-3.5 h-3.5" /> Buka Lampiran Bukti ({verifyTarget.evidenceFileName || 'Dokumen'})
                </button>
              ) : null}
            </div>

            <div>
              <label className="block font-medium mb-1">Catatan Verifikasi (Opsional / Wajib bila menolak)</label>
              <textarea
                rows={2}
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="Contoh: Sertifikat sesuai dan resmi diverifikasi / Lampiran bukti kurang jelas..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleVerifyAchievement('DITOLAK')}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-rose-700 border border-rose-300 bg-rose-50 rounded-lg hover:bg-rose-100"
              >
                <XCircle className="w-4 h-4" /> Tolak Ajuan
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleVerifyAchievement('TERVERIFIKASI')}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#007B4B] rounded-lg hover:bg-[#00633c]"
              >
                <CheckCircle2 className="w-4 h-4" /> Setujui & Verifikasi
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Pratinjau Dokumen Bukti */}
      <Modal
        open={Boolean(previewEvidence)}
        title={`Dokumen Bukti Prestasi — ${previewEvidence?.evidenceFileName || 'Lampiran'}`}
        onClose={() => setPreviewEvidence(null)}
        maxWidth="max-w-3xl"
      >
        {previewEvidence?.evidenceDataUrl && (
          <div className="space-y-4">
            <div className="text-xs text-slate-600">
              <strong className="text-[#093F69]">{previewEvidence.title}</strong> · {previewEvidence.studentName} ({previewEvidence.nim})
            </div>
            {previewEvidence.evidenceMimeType?.startsWith('image/') ? (
              <div className="bg-slate-100 border border-slate-200 rounded-lg p-2 flex justify-center">
                <img
                  src={previewEvidence.evidenceDataUrl}
                  alt={previewEvidence.evidenceFileName || 'Bukti Prestasi'}
                  className="max-h-[460px] object-contain rounded"
                />
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                <object
                  data={previewEvidence.evidenceDataUrl}
                  type="application/pdf"
                  className="w-full h-[460px]"
                >
                  <div className="p-8 text-center text-sm text-slate-600">
                    Pratinjau PDF tidak tersedia di browser ini. Silakan unduh dokumen di bawah.
                  </div>
                </object>
              </div>
            )}
            <div className="flex justify-end">
              <a
                href={previewEvidence.evidenceDataUrl}
                download={previewEvidence.evidenceFileName || `bukti-prestasi-${previewEvidence.nim}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#093F69] text-white text-xs font-semibold hover:bg-[#073153]"
              >
                <Download className="w-4 h-4" /> Unduh Dokumen Bukti
              </a>
            </div>
          </div>
        )}
      </Modal>

      <ParentWhatsAppNotifyModal plan={waPlan} onClose={() => setWaPlan(null)} />
    </div>
  );
}
