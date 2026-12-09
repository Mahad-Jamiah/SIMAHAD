import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  MessageCircle,
  PenTool,
  Plus,
  Save,
  Search,
  Send,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { SignatureModePicker } from '../components/SignatureModePicker';
import { FinalExamTranscriptView } from '../components/FinalExamTranscriptView';
import {
  FINAL_EXAM_PASSING_SCORE,
  buildTranscriptWaMessage,
  evaluateStudentFinalExam,
  formatSubjectPassLabel,
  getSubjectPassStatus,
  isMudirAccount,
  isTranscriptOutdated,
  parseExamScoreInput,
  parseImportedExamMatrix,
  type ImportedExamParseResult,
} from '../lib/finalExam';
import {
  buildFinalExamTranscriptDoc,
  downloadFinalExamTranscriptPdf,
  type FinalExamTranscriptDocModel,
} from '../lib/finalExamTranscriptDocument';
import { buildWhatsappLink } from '../lib/whatsapp';
import { formatDateTimeWita } from '../lib/domainLogic';
import { isAlumniStudent } from '../lib/alumniOutput';
import { exportStyledExcelWorkbook, type ExcelColumnSpec, type ExcelSheetSpec } from '../lib/excelExport';
import type {
  FinalExamScoreRecord,
  FinalExamSubject,
  FinalExamTranscriptRequest,
  MudirContactInfo,
  SignatureMode,
  Student,
} from '../types/simahad';

type ExamTabKey = 'rekapan' | 'pengesahan' | 'input' | 'mapel' | 'wisuda';
type WisudaGenderChoice = 'PUTRA_PUTRI' | 'PUTRA' | 'PUTRI';

const PREDICATE_REFERENCE = [
  { label: 'Mumtaz', range: '≥ 94,5', tone: 'text-[#007B4B]' },
  { label: 'Jayyid Jiddan', range: '89,5 – 94,4', tone: 'text-[#0076BA]' },
  { label: 'Jayyid', range: '79,5 – 89,4', tone: 'text-[#093F69]' },
  { label: 'Maqbul', range: '69,5 – 79,4', tone: 'text-amber-700' },
  { label: 'Dhaif', range: '29,5 – 69,4', tone: 'text-rose-700' },
  { label: "Mubtadi'", range: '0 – 29,4 (< 29,5)', tone: 'text-rose-800' },
];

function formatScoreId(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
}

function predicateTone(predicate: string): 'success' | 'primary' | 'warning' | 'danger' | 'neutral' {
  if (predicate === 'Mumtaz' || predicate === 'Jayyid Jiddan') return 'success';
  if (predicate === 'Jayyid') return 'primary';
  if (predicate === 'Maqbul') return 'warning';
  if (predicate === 'Dhaif' || predicate === "Mubtadi'") return 'danger';
  return 'neutral';
}

export function FinalExamGraduationPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();

  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN_OPERATOR';
  const isPimpinan = user?.role === 'PIMPINAN';
  const isMudir = isMudirAccount(user);
  const isStudentOrAlumni = user?.role === 'MAHASANTRI' || user?.role === 'ALUMNI';
  const canViewWisuda = isAdmin || isPimpinan;
  const canViewPengesahanTab = isAdmin || isPimpinan;

  const [activeTab, setActiveTab] = useState<ExamTabKey>(() => (isMudir ? 'pengesahan' : 'rekapan'));
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'PUTRA' | 'PUTRI'>('ALL');
  const [cohortFilter, setCohortFilter] = useState<string>('ALL');
  const [passFilter, setPassFilter] = useState<'ALL' | 'LULUS_SEMUA' | 'TIDAK_LULUS' | 'BELUM_DINILAI'>('ALL');
  const [predicateFilter, setPredicateFilter] = useState<string>('ALL');
  const [inputPage, setInputPage] = useState(1);

  // Manual score drafts keyed by studentId -> subjectId -> raw string
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [savingAllDrafts, setSavingAllDrafts] = useState(false);

  // Subject management state
  const [subjectEdits, setSubjectEdits] = useState<
    Record<string, { name: string; code: string; passingScore: string; active: boolean }>
  >({});
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');
  const [newSubjectPassing, setNewSubjectPassing] = useState(String(FINAL_EXAM_PASSING_SCORE));
  const [savingSubjectId, setSavingSubjectId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FinalExamSubject | null>(null);

  // Excel import modal state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importPreview, setImportPreview] = useState<ImportedExamParseResult | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [importing, setImporting] = useState(false);

  // Wisuda tab filters
  const [wisudaGenderChoice, setWisudaGenderChoice] = useState<WisudaGenderChoice>('PUTRA_PUTRI');
  const [wisudaCohort, setWisudaCohort] = useState<string>('ALL');
  const [wisudaStatus, setWisudaStatus] = useState<'ALL' | 'AKTIF' | 'ALUMNI'>('ALL');
  const [wisudaPassFilter, setWisudaPassFilter] = useState<'ALL' | 'LULUS_SEMUA' | 'SUDAH_DINILAI'>('ALL');
  const [wisudaSearch, setWisudaSearch] = useState('');
  const [exporting, setExporting] = useState(false);

  // Pengesahan Dokumen Resmi (KHE / Transkrip Nilai -> TTD Mudir)
  const [requestingTranscript, setRequestingTranscript] = useState(false);
  const [waPromptData, setWaPromptData] = useState<{
    request: FinalExamTranscriptRequest;
    mudirContact: MudirContactInfo | null;
  } | null>(null);
  const [previewDoc, setPreviewDoc] = useState<FinalExamTranscriptDocModel | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Mudir bulk signing state
  const [approvalStatusFilter, setApprovalStatusFilter] = useState<'MENUNGGU_PENGESAHAN' | 'DISAHKAN' | 'DITOLAK' | 'ALL'>('MENUNGGU_PENGESAHAN');
  const [approvalSearch, setApprovalSearch] = useState('');
  const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>([]);
  const [signModalRequestIds, setSignModalRequestIds] = useState<string[] | null>(null);
  const [signatureMode, setSignatureMode] = useState<SignatureMode>(() =>
    user?.signatureDataUrl ? 'TTD' : 'QR'
  );
  const [signingBatch, setSigningBatch] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<FinalExamTranscriptRequest | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [rejecting, setRejecting] = useState(false);

  const allSubjects = useMemo(() => {
    return [...(dataset?.finalExamSubjects ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [dataset?.finalExamSubjects]);

  const activeSubjects = useMemo(() => allSubjects.filter((s) => s.active), [allSubjects]);

  const scoreByStudentId = useMemo(() => {
    const map = new Map<string, FinalExamScoreRecord>();
    for (const rec of dataset?.finalExamScores ?? []) {
      map.set(rec.studentId, rec);
    }
    return map;
  }, [dataset?.finalExamScores]);

  const facultyById = useMemo(
    () => new Map((dataset?.faculties ?? []).map((f) => [f.id, f.name])),
    [dataset?.faculties]
  );
  const prodiById = useMemo(
    () => new Map((dataset?.studyPrograms ?? []).map((p) => [p.id, p.name])),
    [dataset?.studyPrograms]
  );
  const dormById = useMemo(
    () => new Map((dataset?.dormitories ?? []).map((d) => [d.id, d.name])),
    [dataset?.dormitories]
  );

  const cohorts = useMemo(() => {
    const set = new Set<string>();
    for (const s of dataset?.students ?? []) {
      if (s.cohort) set.add(s.cohort);
    }
    return Array.from(set).sort().reverse();
  }, [dataset?.students]);

  const evaluatedRows = useMemo(() => {
    const students = dataset?.students ?? [];
    return students.map((student) => {
      const record = scoreByStudentId.get(student.id);
      const rawScores = record?.scores ?? {};
      const evaluation = evaluateStudentFinalExam(allSubjects, rawScores);
      return {
        student,
        record,
        evaluation,
        facultyName: facultyById.get(student.facultyId) ?? '-',
        prodiName: prodiById.get(student.studyProgramId) ?? '-',
        dormName: dormById.get(student.dormitoryId) ?? '-',
      };
    });
  }, [dataset?.students, scoreByStudentId, allSubjects, facultyById, prodiById, dormById]);

  const summaryKpis = useMemo(() => {
    const total = evaluatedRows.length;
    const assessed = evaluatedRows.filter((r) => r.evaluation.averageScore !== null).length;
    const passedAll = evaluatedRows.filter((r) => r.evaluation.passedAll).length;
    const hasFailed = evaluatedRows.filter((r) => r.evaluation.failedCount > 0).length;
    return { total, assessed, passedAll, hasFailed };
  }, [evaluatedRows]);

  const filteredRekapRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluatedRows.filter(({ student, evaluation }) => {
      if (genderFilter !== 'ALL' && student.gender !== genderFilter) return false;
      if (cohortFilter !== 'ALL' && student.cohort !== cohortFilter) return false;
      if (passFilter === 'LULUS_SEMUA' && !evaluation.passedAll) return false;
      if (passFilter === 'TIDAK_LULUS' && evaluation.failedCount === 0) return false;
      if (passFilter === 'BELUM_DINILAI' && evaluation.averageScore !== null) return false;
      if (predicateFilter !== 'ALL' && evaluation.predicate !== predicateFilter) return false;
      if (q) {
        const hay = `${student.fullName} ${student.nim} ${student.cohort}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evaluatedRows, search, genderFilter, cohortFilter, passFilter, predicateFilter]);

  const filteredInputRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluatedRows.filter(({ student }) => {
      if (genderFilter !== 'ALL' && student.gender !== genderFilter) return false;
      if (cohortFilter !== 'ALL' && student.cohort !== cohortFilter) return false;
      if (q) {
        const hay = `${student.fullName} ${student.nim} ${student.cohort}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evaluatedRows, search, genderFilter, cohortFilter]);

  const INPUT_PAGE_SIZE = 20;
  const totalInputPages = Math.max(1, Math.ceil(filteredInputRows.length / INPUT_PAGE_SIZE));
  const safeInputPage = Math.min(inputPage, totalInputPages);
  const pagedInputRows = filteredInputRows.slice(
    (safeInputPage - 1) * INPUT_PAGE_SIZE,
    safeInputPage * INPUT_PAGE_SIZE
  );

  const filteredWisudaRows = useMemo(() => {
    const q = wisudaSearch.trim().toLowerCase();
    return evaluatedRows.filter(({ student, evaluation, facultyName, prodiName }) => {
      if (wisudaGenderChoice === 'PUTRA' && student.gender !== 'PUTRA') return false;
      if (wisudaGenderChoice === 'PUTRI' && student.gender !== 'PUTRI') return false;
      if (wisudaCohort !== 'ALL' && student.cohort !== wisudaCohort) return false;
      if (wisudaStatus === 'AKTIF' && isAlumniStudent(student)) return false;
      if (wisudaStatus === 'ALUMNI' && !isAlumniStudent(student)) return false;
      if (wisudaPassFilter === 'LULUS_SEMUA' && !evaluation.passedAll) return false;
      if (wisudaPassFilter === 'SUDAH_DINILAI' && evaluation.averageScore === null) return false;
      if (q) {
        const hay = `${student.fullName} ${student.nim} ${facultyName} ${prodiName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evaluatedRows, wisudaGenderChoice, wisudaCohort, wisudaStatus, wisudaPassFilter, wisudaSearch]);

  const transcriptRequests = useMemo(
    () =>
      [...(dataset?.finalExamTranscriptRequests ?? [])].sort((a, b) =>
        (b.requestedAt || '').localeCompare(a.requestedAt || '')
      ),
    [dataset?.finalExamTranscriptRequests]
  );

  const pendingTranscriptCount = useMemo(
    () => transcriptRequests.filter((r) => r.status === 'MENUNGGU_PENGESAHAN').length,
    [transcriptRequests]
  );

  const filteredTranscriptRequests = useMemo(() => {
    const q = approvalSearch.trim().toLowerCase();
    return transcriptRequests.filter((r) => {
      if (approvalStatusFilter !== 'ALL' && r.status !== approvalStatusFilter) return false;
      if (q) {
        const hay = `${r.studentName} ${r.nim} ${r.studyProgramName} ${r.documentNumber || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transcriptRequests, approvalStatusFilter, approvalSearch]);

  const signableVisibleRequests = useMemo(
    () => filteredTranscriptRequests.filter((r) => r.status !== 'DISAHKAN'),
    [filteredTranscriptRequests]
  );

  if (loading || !dataset || !user) {
    return <LoadingSkeleton rows={6} />;
  }

  // =========================================================================
  // MAHASANTRI & ALUMNI PERSONAL VIEW (DIKSI FORMAL & PENGESAHAN TTD MUDIR)
  // =========================================================================
  if (isStudentOrAlumni) {
    const myRow = evaluatedRows.find(
      (r) => r.student.id === user.studentId || r.student.userId === user.id
    );
    const evaluation = myRow?.evaluation ?? evaluateStudentFinalExam(allSubjects, {});
    const myRequest = transcriptRequests.find(
      (r) => r.studentId === myRow?.student.id || r.studentId === user.studentId
    );
    const outdated = isTranscriptOutdated(myRequest, myRow?.record);
    const mudirContact = dataset.mudirContact ?? null;
    const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';

    const buildMudirWaHref = (reqItem?: FinalExamTranscriptRequest | null, contact?: MudirContactInfo | null) => {
      const target = contact ?? mudirContact;
      if (!target?.phone) return null;
      const msg = buildTranscriptWaMessage({
        mudirName: target.name,
        studentName: myRow?.student.fullName ?? user.fullName,
        nim: myRow?.student.nim ?? user.nim ?? '-',
        studyProgramName: myRow?.prodiName,
        averageScore: reqItem?.averageScore ?? evaluation.averageScore,
        predicate: reqItem?.predicate ?? evaluation.predicate,
        institution: dataset.institution,
        appOrigin,
      });
      return buildWhatsappLink(target.phone, msg);
    };

    const handleRequestTranscriptSignature = async () => {
      setRequestingTranscript(true);
      try {
        const res = await apiFetch<{
          request: FinalExamTranscriptRequest;
          mudirContact: MudirContactInfo | null;
          alreadyPending?: boolean;
        }>('/api/final-exams/transcript-requests', {
          method: 'POST',
          body: JSON.stringify({}),
        });
        await refreshState();
        setWaPromptData({ request: res.request, mudirContact: res.mudirContact ?? mudirContact });
        pushToast(
          'success',
          res.alreadyPending
            ? 'Permohonan pengesahan Anda masih dalam antrean Mudir Ma’had.'
            : 'Permohonan pengesahan tanda tangan resmi berhasil diajukan kepada Mudir Ma’had.'
        );
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Gagal mengajukan permohonan pengesahan dokumen.'
        );
      } finally {
        setRequestingTranscript(false);
      }
    };

    const myOfficialDoc =
      myRow && myRequest?.status === 'DISAHKAN'
        ? buildFinalExamTranscriptDoc({
            student: myRow.student,
            facultyName: myRow.facultyName,
            studyProgramName: myRow.prodiName,
            dormitoryName: myRow.dormName,
            subjects: allSubjects,
            evaluation,
            request: myRequest,
            institution: dataset.institution,
          })
        : null;

    const handleDownloadMyOfficialPdf = async () => {
      if (!myOfficialDoc) return;
      setDownloadingPdf(true);
      try {
        await downloadFinalExamTranscriptPdf(myOfficialDoc, dataset.institution);
        pushToast('success', 'Dokumen resmi Kartu Hasil Evaluasi Akhir (PDF) berhasil diunduh.');
      } catch {
        pushToast('error', 'Gagal mengunduh dokumen resmi PDF.');
      } finally {
        setDownloadingPdf(false);
      }
    };

    const pendingWaHref = myRequest?.status === 'MENUNGGU_PENGESAHAN' ? buildMudirWaHref(myRequest) : null;
    const modalWaHref = waPromptData ? buildMudirWaHref(waPromptData.request, waPromptData.mudirContact) : null;

    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0076BA]">
                Kartu Hasil Evaluasi Akhir Pembinaan Mahasantri
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-[#093F69] mt-0.5">
                {myRow?.student.fullName ?? user.fullName}
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                NIM <span className="font-mono font-semibold text-slate-800">{myRow?.student.nim ?? user.nim ?? '-'}</span>
                {myRow ? ` · ${myRow.prodiName} · ${myRow.facultyName}` : ''}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-slate-500">Status Kelulusan Evaluasi Akhir</p>
              <div className="mt-1 text-base font-bold">
                {evaluation.averageScore === null ? (
                  <StatusText status="BELUM_DINILAI" label="Belum Dinilai" tone="neutral" />
                ) : evaluation.passedAll ? (
                  <StatusText status="LULUS" label="Memenuhi Syarat Kelulusan (Lulus)" tone="success" />
                ) : (
                  <StatusText status="TIDAK_LULUS" label="Belum Memenuhi Syarat Kelulusan" tone="danger" />
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
              <p className="text-xs font-medium text-slate-500">Nilai Rata-Rata Evaluasi Akhir</p>
              <p className="text-2xl font-bold text-[#093F69] tabular-nums mt-1">
                {formatScoreId(evaluation.averageScore)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Skala Penilaian 0 – 100</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
              <p className="text-xs font-medium text-slate-500">Predikat Kelulusan</p>
              <p className="text-xl font-bold text-[#093F69] mt-1">
                {evaluation.predicate ? (
                  <StatusText
                    status={evaluation.predicate}
                    label={evaluation.predicate}
                    tone={predicateTone(evaluation.predicate)}
                  />
                ) : (
                  <span className="text-slate-400 text-base font-medium">Belum Dinilai</span>
                )}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Berdasarkan rata-rata seluruh komponen evaluasi</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
              <p className="text-xs font-medium text-slate-500">Komponen Evaluasi Lulus</p>
              <p className="text-2xl font-bold text-[#007B4B] tabular-nums mt-1">
                {evaluation.passedCount} / {activeSubjects.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Batas kelulusan ≥ 69,5</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
              <p className="text-xs font-medium text-slate-500">Asrama &amp; Angkatan</p>
              <p className="text-base font-semibold text-slate-800 mt-1.5">{myRow?.dormName ?? '-'}</p>
              <p className="text-[11px] text-slate-500 mt-1">Angkatan {myRow?.student.cohort ?? '-'}</p>
            </div>
          </div>

          {/* PANEL PENGAJUAN & UNDUHAN DOKUMEN RESMI (PENGESAHAN TTD MUDIR) */}
          <div className="mt-5 pt-5 border-t border-slate-200">
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-[#093F69] shrink-0" />
                  <h2 className="text-sm font-bold text-[#093F69]">
                    Dokumen Resmi Kartu Hasil Evaluasi Akhir (Transkrip Nilai Ma’had)
                  </h2>
                  {myRequest?.status === 'MENUNGGU_PENGESAHAN' ? (
                    <StatusText status="MENUNGGU_PENGESAHAN" label="Menunggu Pengesahan Mudir" tone="warning" />
                  ) : myRequest?.status === 'DISAHKAN' ? (
                    <StatusText status="DISAHKAN" label="Telah Disahkan Mudir" tone="success" />
                  ) : myRequest?.status === 'DITOLAK' ? (
                    <StatusText status="DITOLAK" label="Dikembalikan untuk Tinjauan" tone="danger" />
                  ) : null}
                </div>

                {evaluation.averageScore === null ? (
                  <p className="text-xs text-slate-600">
                    Pengajuan pengesahan dokumen resmi dapat dilakukan setelah nilai evaluasi akhir Anda diterbitkan oleh pengelola Ma’had.
                  </p>
                ) : myRequest?.status === 'MENUNGGU_PENGESAHAN' ? (
                  <div className="text-xs text-slate-600 space-y-1">
                    <p>
                      Permohonan tanda tangan resmi telah dikirimkan kepada{' '}
                      <strong className="text-slate-800">{mudirContact?.name || dataset.institution.leaderName}</strong>{' '}
                      pada {formatDateTimeWita(myRequest.requestedAt)}. Unduhan dokumen PDF resmi akan terbuka otomatis setelah disahkan oleh Mudir Ma’had.
                    </p>
                    {!pendingWaHref ? (
                      <p className="text-amber-700">
                        Nomor WhatsApp Mudir belum tercantum pada profil; silakan konfirmasi melalui sekretariat UPT. Ma’had.
                      </p>
                    ) : null}
                  </div>
                ) : myRequest?.status === 'DISAHKAN' ? (
                  <div className="text-xs text-slate-600 space-y-1">
                    <p>
                      Dokumen bernomor <span className="font-mono font-semibold text-slate-900">{myRequest.documentNumber}</span>{' '}
                      telah ditandatangani secara resmi oleh{' '}
                      <strong className="text-slate-800">{myRequest.signer?.name || dataset.institution.leaderName}</strong>{' '}
                      pada {myRequest.signedAt ? formatDateTimeWita(myRequest.signedAt) : '-'}.
                    </p>
                    {outdated ? (
                      <p className="text-amber-700 font-medium">
                        Catatan: Nilai evaluasi akhir Anda diperbarui setelah dokumen disahkan. Anda dapat mengajukan pengesahan ulang agar dokumen resmi memuat pembaruan terbaru.
                      </p>
                    ) : null}
                  </div>
                ) : myRequest?.status === 'DITOLAK' ? (
                  <p className="text-xs text-rose-700">
                    Pengajuan sebelumnya dikembalikan oleh {myRequest.rejectedByName || 'Mudir Ma’had'}:{' '}
                    <strong>{myRequest.rejectionNote || 'Perlu verifikasi ulang data nilai.'}</strong>
                  </p>
                ) : (
                  <p className="text-xs text-slate-600">
                    Untuk memperoleh dokumen resmi Kartu Hasil Evaluasi Akhir berstempel/tanda tangan resmi Mudir Ma’had, silakan ajukan permohonan pengesahan terlebih dahulu. Setelah disahkan oleh Mudir, dokumen resmi PDF siap diunduh.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {myRequest?.status === 'MENUNGGU_PENGESAHAN' ? (
                  <>
                    {pendingWaHref ? (
                      <a
                        href={pendingWaHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#16A34A] text-white text-sm font-semibold hover:bg-[#15803D] transition"
                      >
                        <MessageCircle className="w-4 h-4" />
                        Kirim WhatsApp ke Mudir Ma’had
                      </a>
                    ) : null}
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold">
                      <Clock className="w-3.5 h-3.5" />
                      Menunggu TTD Resmi Mudir
                    </span>
                  </>
                ) : myRequest?.status === 'DISAHKAN' && myOfficialDoc ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(myOfficialDoc)}
                      className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-[#093F69] text-[#093F69] bg-white text-sm font-semibold hover:bg-[#093F69]/5 transition"
                    >
                      <Eye className="w-4 h-4" />
                      Pratinjau Dokumen
                    </button>
                    <button
                      type="button"
                      disabled={downloadingPdf}
                      onClick={handleDownloadMyOfficialPdf}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#093F69] text-white text-sm font-semibold hover:bg-[#073153] disabled:opacity-60 transition"
                    >
                      <Download className="w-4 h-4" />
                      {downloadingPdf ? 'Menyiapkan PDF...' : 'Unduh Dokumen Resmi (PDF)'}
                    </button>
                    {outdated ? (
                      <button
                        type="button"
                        disabled={requestingTranscript}
                        onClick={handleRequestTranscriptSignature}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-amber-400 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 transition"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Ajukan Pengesahan Ulang
                      </button>
                    ) : null}
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={requestingTranscript || evaluation.averageScore === null}
                    onClick={handleRequestTranscriptSignature}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#093F69] text-white text-sm font-semibold hover:bg-[#073153] disabled:opacity-50 transition"
                  >
                    <Send className="w-4 h-4" />
                    {requestingTranscript
                      ? 'Mengirim Permohonan...'
                      : myRequest?.status === 'DITOLAK'
                        ? 'Ajukan Ulang Pengesahan TTD Mudir'
                        : 'Ajukan Pengesahan & Unduh Dokumen Resmi'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-[#093F69]">
              Daftar Nilai Capaian Evaluasi Akhir Pembinaan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Capaian nilai di bawah batas kelulusan 69,5 ditetapkan berstatus Tidak Lulus pada komponen evaluasi terkait.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#093F69] text-white text-left">
                <tr>
                  <th className="px-4 py-3 font-semibold w-14 text-center">No.</th>
                  <th className="px-4 py-3 font-semibold">Komponen Evaluasi Akhir</th>
                  <th className="px-4 py-3 font-semibold text-center w-40">Batas Kelulusan</th>
                  <th className="px-4 py-3 font-semibold text-center w-36">Nilai Perolehan</th>
                  <th className="px-4 py-3 font-semibold text-center w-44">Status Kelulusan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {activeSubjects.map((subj, idx) => {
                  const res = evaluation.subjectResults[subj.id];
                  const val = res?.score ?? null;
                  const status = res?.status ?? 'BELUM_DINILAI';
                  return (
                    <tr key={subj.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-center text-slate-500 tabular-nums">{idx + 1}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{subj.name}</td>
                      <td className="px-4 py-3 text-center text-slate-600 tabular-nums">
                        ≥ {formatScoreId(subj.passingScore)}
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-[#093F69] tabular-nums">
                        {formatScoreId(val)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <StatusText
                          status={status}
                          label={formatSubjectPassLabel(status)}
                          tone={status === 'LULUS' ? 'success' : status === 'TIDAK_LULUS' ? 'danger' : 'neutral'}
                        />
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-50 font-semibold">
                  <td colSpan={3} className="px-4 py-3.5 text-right text-[#093F69]">
                    Nilai Rata-Rata Evaluasi Akhir &amp; Predikat Kelulusan
                  </td>
                  <td className="px-4 py-3.5 text-center text-base font-bold text-[#093F69] tabular-nums">
                    {formatScoreId(evaluation.averageScore)}
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    {evaluation.predicate ? (
                      <StatusText
                        status={evaluation.predicate}
                        label={evaluation.predicate}
                        tone={predicateTone(evaluation.predicate)}
                      />
                    ) : (
                      <span className="text-slate-400 font-normal">Belum Dinilai</span>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#093F69] mb-3">
            Pedoman Konversi Predikat Evaluasi Akhir
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            {PREDICATE_REFERENCE.map((item) => (
              <div key={item.label} className="border border-slate-200 rounded-lg px-3 py-2 bg-slate-50/60">
                <p className={`font-bold ${item.tone}`}>{item.label}</p>
                <p className="text-slate-600 tabular-nums mt-0.5">{item.range}</p>
              </div>
            ))}
          </div>
        </div>

        {/* MODAL KONFIRMASI PENGAJUAN + KIRIM WA KE MUDIR */}
        <Modal
          open={Boolean(waPromptData)}
          onClose={() => setWaPromptData(null)}
          title="Permohonan Pengesahan Terkirim kepada Mudir Ma’had"
          maxWidth="max-w-lg"
        >
          {waPromptData ? (
            <div className="space-y-4 text-sm text-slate-700">
              <p>
                Permohonan pengesahan <strong>Kartu Hasil Evaluasi Akhir Pembinaan Mahasantri</strong> Anda telah tercatat di akun{' '}
                <strong>{waPromptData.mudirContact?.name || dataset.institution.leaderName}</strong>.
              </p>
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
                <p>
                  <span className="text-slate-500">Tujuan Pengesahan:</span>{' '}
                  <strong className="text-slate-900">
                    {waPromptData.mudirContact?.name || dataset.institution.leaderName}
                  </strong>{' '}
                  ({waPromptData.mudirContact?.title || dataset.institution.leaderTitle})
                </p>
                <p>
                  <span className="text-slate-500">Status Dokumen:</span>{' '}
                  <strong className="text-amber-700">Menunggu Tanda Tangan Resmi Mudir</strong>
                </p>
              </div>
              <p className="text-xs text-slate-600">
                Silakan kirimkan pesan pemberitahuan WhatsApp kepada Mudir Ma’had melalui tombol di bawah ini agar permohonan Anda segera ditinjau dan disahkan. Setelah disahkan, tombol <strong>Unduh Dokumen Resmi (PDF)</strong> akan otomatis aktif pada halaman ini.
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setWaPromptData(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Tutup
                </button>
                {modalWaHref ? (
                  <a
                    href={modalWaHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16A34A] text-white text-sm font-semibold hover:bg-[#15803D] transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Kirim WhatsApp ke Mudir Ma’had
                  </a>
                ) : (
                  <span className="text-xs text-amber-700 font-medium">
                    Nomor WA Mudir belum diatur pada profil.
                  </span>
                )}
              </div>
            </div>
          ) : null}
        </Modal>

        {/* MODAL PRATINJAU DOKUMEN RESMI */}
        <Modal
          open={Boolean(previewDoc)}
          onClose={() => setPreviewDoc(null)}
          title="Pratinjau Dokumen Resmi Kartu Hasil Evaluasi Akhir"
          maxWidth="max-w-4xl"
        >
          {previewDoc ? (
            <div className="space-y-4">
              <FinalExamTranscriptView doc={previewDoc} inst={dataset.institution} />
              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={handleDownloadMyOfficialPdf}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#093F69] text-white text-sm font-semibold hover:bg-[#073153] disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  {downloadingPdf ? 'Menyiapkan PDF...' : 'Unduh Dokumen Resmi (PDF)'}
                </button>
              </div>
            </div>
          ) : null}
        </Modal>
      </div>
    );
  }

  // =========================================================================
  // STAFF HANDLERS (ADMIN / SUPER ADMIN / PIMPINAN / PENGASUH)
  // =========================================================================
  const getDraftValue = (studentId: string, subjectId: string): string => {
    const studentDraft = drafts[studentId];
    if (studentDraft && Object.prototype.hasOwnProperty.call(studentDraft, subjectId)) {
      return studentDraft[subjectId];
    }
    const existing = scoreByStudentId.get(studentId)?.scores?.[subjectId];
    return existing === null || existing === undefined ? '' : String(existing);
  };

  const setDraftValue = (studentId: string, subjectId: string, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] ?? {}),
        [subjectId]: value,
      },
    }));
  };

  const getEffectiveStudentScores = (studentId: string): Record<string, number | null> => {
    const existing = scoreByStudentId.get(studentId)?.scores ?? {};
    const out: Record<string, number | null> = { ...existing };
    const studentDraft = drafts[studentId];
    if (studentDraft) {
      for (const [subjId, raw] of Object.entries(studentDraft)) {
        const parsed = parseExamScoreInput(raw);
        out[subjId] = parsed.ok ? parsed.value : null;
      }
    }
    return out;
  };

  const handleSaveSingleStudentScore = async (student: Student) => {
    const studentDraft = drafts[student.id];
    const existing = scoreByStudentId.get(student.id)?.scores ?? {};
    const payloadScores: Record<string, number | null> = {};
    for (const subj of activeSubjects) {
      const raw =
        studentDraft && Object.prototype.hasOwnProperty.call(studentDraft, subj.id)
          ? studentDraft[subj.id]
          : existing[subj.id] === null || existing[subj.id] === undefined
            ? ''
            : String(existing[subj.id]);
      const parsed = parseExamScoreInput(raw);
      if (!parsed.ok) {
        pushToast('error', `Nilai ${subj.name} untuk ${student.fullName}: ${parsed.error}`);
        return;
      }
      payloadScores[subj.id] = parsed.value;
    }

    setSavingStudentId(student.id);
    try {
      await apiFetch(`/api/final-exams/scores/${student.id}`, {
        method: 'PUT',
        body: JSON.stringify({ scores: payloadScores }),
      });
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[student.id];
        return next;
      });
      await refreshState();
      pushToast('success', `Nilai ujian akhir ${student.fullName} berhasil disimpan.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan nilai ujian.');
    } finally {
      setSavingStudentId(null);
    }
  };

  const dirtyStudentIds = Object.keys(drafts);

  const handleSaveAllDrafts = async () => {
    if (dirtyStudentIds.length === 0) return;
    const rows: Array<{ studentId: string; scores: Record<string, number | null> }> = [];
    for (const studentId of dirtyStudentIds) {
      const student = dataset.students.find((s) => s.id === studentId);
      if (!student) continue;
      const existing = scoreByStudentId.get(studentId)?.scores ?? {};
      const studentDraft = drafts[studentId] ?? {};
      const scores: Record<string, number | null> = {};
      for (const subj of activeSubjects) {
        const raw = Object.prototype.hasOwnProperty.call(studentDraft, subj.id)
          ? studentDraft[subj.id]
          : existing[subj.id] === null || existing[subj.id] === undefined
            ? ''
            : String(existing[subj.id]);
        const parsed = parseExamScoreInput(raw);
        if (!parsed.ok) {
          pushToast('error', `Nilai ${subj.name} milik ${student.fullName}: ${parsed.error}`);
          return;
        }
        scores[subj.id] = parsed.value;
      }
      rows.push({ studentId, scores });
    }

    setSavingAllDrafts(true);
    try {
      const res = await apiFetch<{ savedCount: number }>('/api/final-exams/scores/import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      setDrafts({});
      await refreshState();
      pushToast('success', `${res.savedCount} baris nilai ujian akhir berhasil disimpan sekaligus.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan perubahan massal.');
    } finally {
      setSavingAllDrafts(false);
    }
  };

  const handleDownloadScoreTemplate = async () => {
    setExporting(true);
    try {
      const columns: ExcelColumnSpec[] = [
        { header: 'No.', key: 'no', width: 6, align: 'center' },
        { header: 'NIM', key: 'nim', width: 16, align: 'center' },
        { header: 'Nama Lengkap', key: 'fullName', width: 28, align: 'left' },
        { header: 'Putra/Putri', key: 'gender', width: 12, align: 'center' },
        { header: 'Angkatan', key: 'cohort', width: 11, align: 'center' },
        ...activeSubjects.map<ExcelColumnSpec>((subj) => ({
          header: subj.name,
          key: subj.id,
          width: Math.max(15, subj.name.length + 3),
          align: 'center',
        })),
      ];

      const rows = filteredInputRows.map(({ student, record }, idx) => {
        const base: Record<string, string | number | null | undefined> = {
          no: idx + 1,
          nim: student.nim,
          fullName: student.fullName,
          gender: student.gender === 'PUTRA' ? 'Putra' : 'Putri',
          cohort: student.cohort || '-',
        };
        for (const subj of activeSubjects) {
          const val = record?.scores?.[subj.id];
          base[subj.id] = val === null || val === undefined ? '' : val;
        }
        return base;
      });

      await exportStyledExcelWorkbook({
        fileName: `Template_Input_Nilai_Ujian_Akhir_${new Date().toISOString().slice(0, 10)}.xlsx`,
        sheets: [
          {
            name: 'Input Nilai Evaluasi Akhir',
            title: 'TEMPLATE PENGISIAN NILAI EVALUASI AKHIR PEMBINAAN MAHASANTRI',
            subtitle: `Isi nilai angka 0–100 pada kolom komponen evaluasi akhir (batas kelulusan ≥ 69,5), lalu unggah kembali ke menu Input & Impor Nilai SIMA’HAD · Total: ${rows.length} Mahasantri`,
            columns,
            rows,
          },
        ],
      });
      pushToast('success', 'File Excel pengisian nilai ujian berhasil diunduh.');
    } catch {
      pushToast('error', 'Gagal membuat file Excel pengisian nilai.');
    } finally {
      setExporting(false);
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        pushToast('error', 'File Excel tidak memiliki lembar kerja.');
        return;
      }
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheetName], {
        header: 1,
        raw: true,
        defval: '',
      });
      const parsed = parseImportedExamMatrix(matrix, dataset.students, allSubjects);
      setImportFileName(file.name);
      setImportPreview(parsed);
    } catch {
      pushToast('error', 'File Excel tidak dapat dibaca. Pastikan format .xlsx atau .csv valid.');
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview || importPreview.items.length === 0) return;
    setImporting(true);
    try {
      const res = await apiFetch<{ savedCount: number; skippedCount: number }>(
        '/api/final-exams/scores/import',
        {
          method: 'POST',
          body: JSON.stringify({
            rows: importPreview.items.map((r) => ({
              studentId: r.studentId,
              nim: r.nim,
              scores: r.scores,
            })),
          }),
        }
      );
      setImportPreview(null);
      setDrafts({});
      await refreshState();
      pushToast(
        'success',
        `Impor selesai: ${res.savedCount} mahasantri tersimpan${res.skippedCount > 0 ? `, ${res.skippedCount} dilewati` : ''}.`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan hasil impor.');
    } finally {
      setImporting(false);
    }
  };

  const handleExportRekapExcel = async () => {
    setExporting(true);
    try {
      const columns: ExcelColumnSpec[] = [
        { header: 'No.', key: 'no', width: 6, align: 'center' },
        { header: 'Nama Lengkap', key: 'fullName', width: 28, align: 'left' },
        { header: 'NIM', key: 'nim', width: 16, align: 'center' },
        { header: 'Putra/Putri', key: 'gender', width: 12, align: 'center' },
        { header: 'Angkatan', key: 'cohort', width: 11, align: 'center' },
        ...activeSubjects.flatMap<ExcelColumnSpec>((subj) => [
          { header: `Nilai ${subj.name}`, key: `score_${subj.id}`, width: 14, align: 'center' },
          {
            header: `Ket. ${subj.name}`,
            key: `status_${subj.id}`,
            width: 14,
            align: 'center',
            highlightPassStatus: true,
          },
        ]),
        { header: 'Nilai Rata-Rata', key: 'average', width: 16, align: 'center' },
        { header: 'Predikat', key: 'predicate', width: 16, align: 'center' },
        { header: 'Status Kelulusan', key: 'overallPass', width: 18, align: 'center', highlightPassStatus: true },
      ];

      const rows = filteredRekapRows.map(({ student, evaluation }, idx) => {
        const row: Record<string, string | number | null | undefined> = {
          no: idx + 1,
          fullName: student.fullName,
          nim: student.nim,
          gender: student.gender === 'PUTRA' ? 'Putra' : 'Putri',
          cohort: student.cohort || '-',
          average: evaluation.averageScore ?? '-',
          predicate: evaluation.predicate || 'Belum Dinilai',
          overallPass:
            evaluation.averageScore === null
              ? 'Belum Dinilai'
              : evaluation.passedAll
                ? 'Lulus'
                : 'Tidak Lulus',
        };
        for (const subj of activeSubjects) {
          const res = evaluation.subjectResults[subj.id];
          row[`score_${subj.id}`] = res?.score ?? '-';
          row[`status_${subj.id}`] = res?.label ?? 'Belum Dinilai';
        }
        return row;
      });

      await exportStyledExcelWorkbook({
        fileName: `Rekap_Nilai_Ujian_Akhir_Mahasantri_${new Date().toISOString().slice(0, 10)}.xlsx`,
        sheets: [
          {
            name: 'Rekap Nilai Ujian Akhir',
            title: 'REKAPITULASI NILAI UJIAN AKHIR & PREDIKAT MAHASANTRI',
            subtitle: `Standar Kelulusan per Mata Ujian: ≥ 69,5 · Total Baris: ${rows.length} Mahasantri`,
            columns,
            rows,
          },
        ],
      });
      pushToast('success', 'Rekap nilai ujian akhir (Excel) berhasil diunduh.');
    } catch {
      pushToast('error', 'Gagal mengekspor rekap nilai.');
    } finally {
      setExporting(false);
    }
  };

  const buildWisudaSheet = (
    sheetName: string,
    title: string,
    rowsData: typeof filteredWisudaRows
  ): ExcelSheetSpec => {
    const columns: ExcelColumnSpec[] = [
      { header: 'No.', key: 'no', width: 6, align: 'center' },
      { header: 'Nama Lengkap', key: 'fullName', width: 28, align: 'left' },
      { header: 'NIM', key: 'nim', width: 16, align: 'center' },
      { header: 'Jenis Kelamin', key: 'genderLabel', width: 18, align: 'center' },
      { header: 'Tempat & Tanggal Lahir', key: 'ttl', width: 26, align: 'left' },
      { header: 'Program Studi', key: 'prodi', width: 24, align: 'left' },
      { header: 'Fakultas', key: 'fakultas', width: 28, align: 'left' },
      { header: 'Nama Ayah', key: 'fatherName', width: 22, align: 'left' },
      { header: 'Nama Ibu', key: 'motherName', width: 22, align: 'left' },
      ...activeSubjects.flatMap<ExcelColumnSpec>((subj) => [
        { header: `Nilai ${subj.name}`, key: `score_${subj.id}`, width: 14, align: 'center' },
        {
          header: `Ket. ${subj.name}`,
          key: `status_${subj.id}`,
          width: 14,
          align: 'center',
          highlightPassStatus: true,
        },
      ]),
      { header: 'Nilai Rata-Rata Ujian Akhir', key: 'average', width: 18, align: 'center' },
      { header: 'Predikat', key: 'predicate', width: 16, align: 'center' },
    ];

    const rows = rowsData.map(({ student, evaluation, facultyName, prodiName }, idx) => {
      const row: Record<string, string | number | null | undefined> = {
        no: idx + 1,
        fullName: student.fullName,
        nim: student.nim,
        genderLabel: student.gender === 'PUTRA' ? 'Laki-laki (Putra)' : 'Perempuan (Putri)',
        ttl: student.birthPlaceDate || '-',
        prodi: prodiName,
        fakultas: facultyName,
        fatherName: student.fatherName || '-',
        motherName: student.motherName || '-',
        average: evaluation.averageScore ?? '-',
        predicate: evaluation.predicate || 'Belum Dinilai',
      };
      for (const subj of activeSubjects) {
        const res = evaluation.subjectResults[subj.id];
        row[`score_${subj.id}`] = res?.score ?? '-';
        row[`status_${subj.id}`] = res?.label ?? 'Belum Dinilai';
      }
      return row;
    });

    return {
      name: sheetName,
      title,
      subtitle: `Landasan Pengisian Sertifikat Wisuda Mahasantri · Standar Lulus ≥ 69,5 · Total: ${rows.length} Mahasantri`,
      columns,
      rows,
    };
  };

  const handleDownloadWisudaExcel = async () => {
    setExporting(true);
    try {
      const sheets: ExcelSheetSpec[] = [];
      if (wisudaGenderChoice === 'PUTRA_PUTRI') {
        const putraRows = filteredWisudaRows.filter((r) => r.student.gender === 'PUTRA');
        const putriRows = filteredWisudaRows.filter((r) => r.student.gender === 'PUTRI');
        sheets.push(
          buildWisudaSheet('Wisuda Putra', 'DATA SERTIFIKAT WISUDA MAHASANTRI PUTRA', putraRows),
          buildWisudaSheet('Wisuda Putri', 'DATA SERTIFIKAT WISUDA MAHASANTRI PUTRI', putriRows)
        );
      } else if (wisudaGenderChoice === 'PUTRA') {
        sheets.push(
          buildWisudaSheet('Wisuda Putra', 'DATA SERTIFIKAT WISUDA MAHASANTRI PUTRA', filteredWisudaRows)
        );
      } else {
        sheets.push(
          buildWisudaSheet('Wisuda Putri', 'DATA SERTIFIKAT WISUDA MAHASANTRI PUTRI', filteredWisudaRows)
        );
      }

      const suffix =
        wisudaGenderChoice === 'PUTRA_PUTRI'
          ? 'Putra_dan_Putri'
          : wisudaGenderChoice === 'PUTRA'
            ? 'Putra'
            : 'Putri';
      await exportStyledExcelWorkbook({
        fileName: `Data_Wisuda_Mahasantri_${suffix}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        sheets,
      });
      pushToast('success', 'Data Sertifikat Wisuda Mahasantri (Excel) berhasil diunduh.');
    } catch {
      pushToast('error', 'Gagal membuat file Excel Data Wisuda.');
    } finally {
      setExporting(false);
    }
  };

  // Subject CRUD handlers
  const getSubjectDraft = (subj: FinalExamSubject) =>
    subjectEdits[subj.id] ?? {
      name: subj.name,
      code: subj.code,
      passingScore: String(subj.passingScore),
      active: subj.active,
    };

  const handleSaveSubject = async (subj: FinalExamSubject) => {
    const edit = getSubjectDraft(subj);
    const parsedPassing = parseExamScoreInput(edit.passingScore);
    if (!parsedPassing.ok || parsedPassing.value === null) {
      pushToast('error', 'Standar kelulusan harus berupa angka 0–100.');
      return;
    }
    setSavingSubjectId(subj.id);
    try {
      await apiFetch(`/api/final-exams/subjects/${subj.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: edit.name.trim(),
          code: edit.code.trim(),
          passingScore: parsedPassing.value,
          active: edit.active,
        }),
      });
      setSubjectEdits((prev) => {
        const next = { ...prev };
        delete next[subj.id];
        return next;
      });
      await refreshState();
      pushToast('success', `Komponen evaluasi "${edit.name.trim()}" berhasil diperbarui.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui komponen evaluasi.');
    } finally {
      setSavingSubjectId(null);
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSubjectName.trim();
    if (trimmed.length < 2) {
      pushToast('error', 'Nama komponen evaluasi minimal 2 karakter.');
      return;
    }
    const parsedPassing = parseExamScoreInput(newSubjectPassing);
    if (!parsedPassing.ok || parsedPassing.value === null) {
      pushToast('error', 'Batas kelulusan harus berupa angka 0–100.');
      return;
    }
    setSavingSubjectId('NEW');
    try {
      await apiFetch('/api/final-exams/subjects', {
        method: 'POST',
        body: JSON.stringify({
          name: trimmed,
          code: newSubjectCode.trim() || undefined,
          passingScore: parsedPassing.value,
          active: true,
        }),
      });
      setNewSubjectName('');
      setNewSubjectCode('');
      setNewSubjectPassing(String(FINAL_EXAM_PASSING_SCORE));
      await refreshState();
      pushToast('success', `Komponen evaluasi "${trimmed}" berhasil ditambahkan.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menambahkan komponen evaluasi.');
    } finally {
      setSavingSubjectId(null);
    }
  };

  const handleDeleteSubject = async () => {
    if (!deleteTarget) return;
    setSavingSubjectId(deleteTarget.id);
    try {
      await apiFetch(`/api/final-exams/subjects/${deleteTarget.id}`, { method: 'DELETE' });
      const deletedName = deleteTarget.name;
      setDeleteTarget(null);
      await refreshState();
      pushToast('success', `Komponen evaluasi "${deletedName}" dihapus.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menghapus komponen evaluasi.');
    } finally {
      setSavingSubjectId(null);
    }
  };

  // Mudir transcript signing & preview handlers
  const buildStaffTranscriptDoc = (reqItem: FinalExamTranscriptRequest): FinalExamTranscriptDocModel | null => {
    const matched = evaluatedRows.find((r) => r.student.id === reqItem.studentId);
    if (!matched) return null;
    return buildFinalExamTranscriptDoc({
      student: matched.student,
      facultyName: matched.facultyName,
      studyProgramName: matched.prodiName,
      dormitoryName: matched.dormName,
      subjects: allSubjects,
      evaluation: matched.evaluation,
      request: reqItem,
      institution: dataset.institution,
    });
  };

  const toggleSelectRequest = (id: string) => {
    setSelectedRequestIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allSignableSelected =
    signableVisibleRequests.length > 0 &&
    signableVisibleRequests.every((r) => selectedRequestIds.includes(r.id));

  const toggleSelectAllSignable = () => {
    if (allSignableSelected) {
      const visibleIds = new Set(signableVisibleRequests.map((r) => r.id));
      setSelectedRequestIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const merged = new Set([...selectedRequestIds, ...signableVisibleRequests.map((r) => r.id)]);
      setSelectedRequestIds(Array.from(merged));
    }
  };

  const openSignModal = (ids: string[]) => {
    if (!isMudir || ids.length === 0) return;
    setSignatureMode(user.signatureDataUrl ? 'TTD' : 'QR');
    setSignModalRequestIds(ids);
  };

  const handleConfirmMudirSign = async () => {
    if (!signModalRequestIds || signModalRequestIds.length === 0) return;
    setSigningBatch(true);
    try {
      const res = await apiFetch<{ signedCount: number }>('/api/final-exams/transcript-requests/sign', {
        method: 'POST',
        body: JSON.stringify({
          requestIds: signModalRequestIds,
          signatureMode,
        }),
      });
      setSignModalRequestIds(null);
      setSelectedRequestIds((prev) => prev.filter((id) => !signModalRequestIds.includes(id)));
      await refreshState();
      pushToast(
        'success',
        `${res.signedCount} dokumen Kartu Hasil Evaluasi Akhir berhasil disahkan dengan tanda tangan resmi Mudir.`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengesahkan dokumen nilai.');
    } finally {
      setSigningBatch(false);
    }
  };

  const handleConfirmMudirReject = async () => {
    if (!rejectTarget) return;
    setRejecting(true);
    try {
      await apiFetch(`/api/final-exams/transcript-requests/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ note: rejectNote.trim() }),
      });
      setRejectTarget(null);
      setRejectNote('');
      await refreshState();
      pushToast('success', 'Permohonan pengesahan dikembalikan beserta catatan kepada mahasantri.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengembalikan permohonan.');
    } finally {
      setRejecting(false);
    }
  };

  const handleDownloadSignedDocPdf = async (docModel: FinalExamTranscriptDocModel) => {
    setDownloadingPdf(true);
    try {
      await downloadFinalExamTranscriptPdf(docModel, dataset.institution);
      pushToast('success', 'Dokumen resmi Kartu Hasil Evaluasi Akhir (PDF) berhasil diunduh.');
    } catch {
      pushToast('error', 'Gagal mengunduh berkas PDF dokumen resmi.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const tabs: Array<{
    key: ExamTabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { key: 'rekapan', label: 'Rekap Nilai & Predikat', icon: Award },
    ...(canViewPengesahanTab
      ? [
          {
            key: 'pengesahan' as const,
            label: isMudir ? 'Pengesahan TTD Mudir' : 'Status Pengesahan Dokumen',
            icon: FileCheck2,
            badge: pendingTranscriptCount,
          },
        ]
      : []),
    ...(isAdmin
      ? [
          { key: 'input' as const, label: 'Input & Impor Nilai', icon: ClipboardCheck },
          { key: 'mapel' as const, label: 'Kelola Komponen Evaluasi', icon: BookOpenCheck },
        ]
      : []),
    ...(canViewWisuda ? [{ key: 'wisuda' as const, label: 'Data Wisuda Mahasantri', icon: GraduationCap }] : []),
  ];

  const safeActiveTab: ExamTabKey = tabs.some((t) => t.key === activeTab) ? activeTab : 'rekapan';

  const matchedImportSubjects = importPreview
    ? activeSubjects.filter((s) => importPreview.matchedSubjectIds.includes(s.id))
    : [];

  return (
    <div className="space-y-6">
      {/* Header & KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#093F69]">
              Evaluasi Akhir Mahasantri &amp; Data Wisuda
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Pengelolaan komponen evaluasi akhir, pengisian &amp; impor Excel nilai, penetapan kelulusan otomatis (≥ 69,5) beserta predikat, pengesahan dokumen resmi Mudir, serta pengunduhan data sertifikat wisuda.
            </p>
          </div>
          {canViewWisuda && safeActiveTab !== 'wisuda' ? (
            <button
              type="button"
              onClick={() => setActiveTab('wisuda')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#093F69] text-white text-sm font-semibold hover:bg-[#073153] transition shrink-0 self-start"
            >
              <GraduationCap className="w-4 h-4" />
              Siapkan Data Wisuda
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <p className="text-xs font-medium text-slate-500">Komponen Evaluasi Aktif</p>
            <p className="text-2xl font-bold text-[#093F69] tabular-nums mt-1">{activeSubjects.length}</p>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              {activeSubjects.map((s) => s.code || s.name).join(', ')}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <p className="text-xs font-medium text-slate-500">Mahasantri Sudah Dinilai</p>
            <p className="text-2xl font-bold text-[#0076BA] tabular-nums mt-1">
              {summaryKpis.assessed}{' '}
              <span className="text-sm font-normal text-slate-500">/ {summaryKpis.total}</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Nilai tersimpan pada sistem</p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <p className="text-xs font-medium text-slate-500">Memenuhi Syarat Kelulusan</p>
            <p className="text-2xl font-bold text-[#007B4B] tabular-nums mt-1">{summaryKpis.passedAll}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Seluruh komponen evaluasi ≥ 69,5</p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <p className="text-xs font-medium text-slate-500">Belum Memenuhi Batas (&lt; 69,5)</p>
            <p className="text-2xl font-bold text-[#E12632] tabular-nums mt-1">{summaryKpis.hasFailed}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Terdapat komponen belum lulus</p>
          </div>
        </div>

        {/* Accessible Tab Navigation */}
        <div
          role="tablist"
          aria-label="Navigasi Evaluasi Akhir dan Wisuda"
          className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-slate-200"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected = safeActiveTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold border transition ${
                  selected
                    ? 'bg-[#093F69] text-white border-[#093F69]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
                {typeof tab.badge === 'number' && tab.badge > 0 ? (
                  <span
                    className={`ml-0.5 px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums ${
                      selected ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: REKAP NILAI & PREDIKAT                                       */}
      {/* =================================================================== */}
      {safeActiveTab === 'rekapan' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[170px] max-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama atau NIM..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0076BA]/30"
                />
              </div>
              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value as 'ALL' | 'PUTRA' | 'PUTRI')}
                className="px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">Putra &amp; Putri</option>
                <option value="PUTRA">Putra Saja</option>
                <option value="PUTRI">Putri Saja</option>
              </select>
              <select
                value={cohortFilter}
                onChange={(e) => setCohortFilter(e.target.value)}
                className="px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">Semua Angkatan</option>
                {cohorts.map((c) => (
                  <option key={c} value={c}>
                    Angkatan {c}
                  </option>
                ))}
              </select>
              <select
                value={passFilter}
                onChange={(e) => setPassFilter(e.target.value as typeof passFilter)}
                className="px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">Semua Kelulusan</option>
                <option value="LULUS_SEMUA">Lulus Semua Mapel</option>
                <option value="TIDAK_LULUS">Ada Tidak Lulus (&lt; 69,5)</option>
                <option value="BELUM_DINILAI">Belum Dinilai</option>
              </select>
              <select
                value={predicateFilter}
                onChange={(e) => setPredicateFilter(e.target.value)}
                className="px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">Semua Predikat</option>
                {PREDICATE_REFERENCE.map((p) => (
                  <option key={p.label} value={p.label}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportRekapExcel}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#007B4B] text-white text-sm font-semibold hover:bg-[#00633c] disabled:opacity-60 transition shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Unduh Rekap Excel (.xlsx)
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 text-xs uppercase">
                <tr>
                  <th className="px-3 py-3 text-center w-12">No</th>
                  <th className="px-3 py-3 text-left min-w-[200px]">Mahasantri</th>
                  <th className="px-3 py-3 text-center w-20">Asrama</th>
                  {activeSubjects.map((subj) => (
                    <th key={subj.id} className="px-3 py-3 text-center min-w-[115px]">
                      <div>{subj.name}</div>
                      <div className="text-[10px] font-normal text-slate-500 normal-case">
                        Min {formatScoreId(subj.passingScore)}
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-3 text-center w-24">Rata-Rata</th>
                  <th className="px-3 py-3 text-center w-32">Predikat</th>
                  <th className="px-3 py-3 text-center w-32">Kelulusan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRekapRows.length === 0 ? (
                  <tr>
                    <td colSpan={6 + activeSubjects.length} className="px-4 py-10 text-center text-slate-500">
                      Tidak ada data mahasantri sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredRekapRows.slice(0, 60).map(({ student, evaluation }, idx) => (
                    <tr key={student.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-3 text-center text-slate-500 tabular-nums">{idx + 1}</td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-slate-900">{student.fullName}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {student.nim} · Angk. {student.cohort || '-'}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-center text-xs font-medium text-slate-700">
                        {student.gender === 'PUTRA' ? 'Putra' : 'Putri'}
                      </td>
                      {activeSubjects.map((subj) => {
                        const res = evaluation.subjectResults[subj.id];
                        const val = res?.score ?? null;
                        const status = res?.status ?? 'BELUM_DINILAI';
                        return (
                          <td key={subj.id} className="px-3 py-2.5 text-center">
                            <div className="font-semibold text-slate-900 tabular-nums">
                              {formatScoreId(val)}
                            </div>
                            <div
                              className={`text-[11px] font-medium ${
                                status === 'LULUS'
                                  ? 'text-[#007B4B]'
                                  : status === 'TIDAK_LULUS'
                                    ? 'text-[#E12632]'
                                    : 'text-slate-400'
                              }`}
                            >
                              {formatSubjectPassLabel(status)}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-center font-bold text-[#093F69] tabular-nums">
                        {formatScoreId(evaluation.averageScore)}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {evaluation.predicate ? (
                          <StatusText
                            status={evaluation.predicate}
                            label={evaluation.predicate}
                            tone={predicateTone(evaluation.predicate)}
                          />
                        ) : (
                          <span className="text-xs text-slate-400">Belum Dinilai</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {evaluation.averageScore === null ? (
                          <StatusText status="BELUM_DINILAI" label="Belum Dinilai" tone="neutral" />
                        ) : evaluation.passedAll ? (
                          <StatusText status="LULUS" label="Lulus" tone="success" />
                        ) : (
                          <StatusText status="TIDAK_LULUS" label="Tidak Lulus" tone="danger" />
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {filteredRekapRows.length > 60 ? (
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-600">
              Menampilkan 60 baris pertama dari {filteredRekapRows.length} mahasantri. Gunakan pencarian atau unduh file Excel untuk melihat seluruh data.
            </div>
          ) : null}
        </div>
      ) : null}

      {/* =================================================================== */}
      {/* TAB 1B: PENGESAHAN DOKUMEN RESMI HASIL EVALUASI (KHUSUS MUDIR)      */}
      {/* =================================================================== */}
      {safeActiveTab === 'pengesahan' && canViewPengesahanTab ? (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#093F69]">
                  Pengesahan Tanda Tangan Resmi Dokumen Hasil Evaluasi Akhir
                </h2>
                <p className="text-xs text-slate-600 mt-1 max-w-3xl">
                  {isMudir
                    ? 'Centang satu atau beberapa permohonan mahasantri untuk membubuhkan tanda tangan resmi secara serentak tanpa perlu konfirmasi satu per satu. Setelah disahkan, dokumen resmi Kartu Hasil Evaluasi Akhir (PDF) otomatis tersedia di akun masing-masing mahasantri.'
                    : 'Pemantauan status pengajuan tanda tangan resmi Kartu Hasil Evaluasi Akhir. Kewenangan pengesahan dan pembubuhan tanda tangan resmi hanya tersedia pada akun Mudir Ma’had.'}
                </p>
              </div>
              {isMudir ? (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={selectedRequestIds.length === 0}
                    onClick={() => openSignModal(selectedRequestIds)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#093F69] text-white text-sm font-semibold hover:bg-[#073153] disabled:opacity-45 transition"
                  >
                    <PenTool className="w-4 h-4" />
                    Sahkan &amp; Tandatangani Terpilih ({selectedRequestIds.length})
                  </button>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: 'MENUNGGU_PENGESAHAN', label: `Menunggu Pengesahan (${pendingTranscriptCount})` },
                    { key: 'DISAHKAN', label: 'Telah Disahkan' },
                    { key: 'DITOLAK', label: 'Dikembalikan' },
                    { key: 'ALL', label: 'Semua' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => {
                      setApprovalStatusFilter(f.key);
                      setSelectedRequestIds([]);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      approvalStatusFilter === f.key
                        ? 'bg-[#093F69] text-white border-[#093F69]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="relative min-w-[220px] max-w-xs flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={approvalSearch}
                  onChange={(e) => setApprovalSearch(e.target.value)}
                  placeholder="Cari nama, NIM, atau nomor dokumen..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0076BA]/30"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-700">
                  <tr>
                    {isMudir ? (
                      <th className="px-3 py-3 text-center w-11">
                        <input
                          type="checkbox"
                          aria-label="Pilih semua permohonan menunggu pengesahan"
                          checked={allSignableSelected}
                          disabled={signableVisibleRequests.length === 0}
                          onChange={toggleSelectAllSignable}
                          className="w-4 h-4 rounded border-slate-300 text-[#093F69] focus:ring-[#0076BA]"
                        />
                      </th>
                    ) : null}
                    <th className="px-3 py-3 text-left min-w-[200px]">Mahasantri</th>
                    <th className="px-3 py-3 text-left min-w-[180px]">Prodi &amp; Asrama</th>
                    <th className="px-3 py-3 text-center w-24">Rata-Rata</th>
                    <th className="px-3 py-3 text-center w-28">Predikat</th>
                    <th className="px-3 py-3 text-left min-w-[160px]">Nomor &amp; Waktu</th>
                    <th className="px-3 py-3 text-center w-36">Status</th>
                    <th className="px-3 py-3 text-right min-w-[190px]">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredTranscriptRequests.length === 0 ? (
                    <tr>
                      <td colSpan={isMudir ? 8 : 7} className="px-4 py-10 text-center text-slate-500">
                        Belum ada permohonan pengesahan dokumen pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    filteredTranscriptRequests.map((reqItem) => {
                      const canSelect = isMudir && reqItem.status !== 'DISAHKAN';
                      const checked = selectedRequestIds.includes(reqItem.id);
                      const docModel = buildStaffTranscriptDoc(reqItem);
                      const displayAvg =
                        reqItem.status === 'DISAHKAN'
                          ? reqItem.averageScore
                          : docModel?.averageScore ?? reqItem.averageScore;
                      const displayPredicate =
                        reqItem.status === 'DISAHKAN'
                          ? reqItem.predicate
                          : docModel?.predicate ?? reqItem.predicate;
                      return (
                        <tr
                          key={reqItem.id}
                          className={checked ? 'bg-sky-50/70' : 'hover:bg-slate-50/70'}
                        >
                          {isMudir ? (
                            <td className="px-3 py-3 text-center">
                              {canSelect ? (
                                <input
                                  type="checkbox"
                                  aria-label={`Pilih ${reqItem.studentName}`}
                                  checked={checked}
                                  onChange={() => toggleSelectRequest(reqItem.id)}
                                  className="w-4 h-4 rounded border-slate-300 text-[#093F69] focus:ring-[#0076BA]"
                                />
                              ) : (
                                <CheckCircle2 className="w-4 h-4 text-[#007B4B] mx-auto" />
                              )}
                            </td>
                          ) : null}
                          <td className="px-3 py-3">
                            <p className="font-semibold text-slate-900">{reqItem.studentName}</p>
                            <p className="text-xs text-slate-500 font-mono">
                              {reqItem.nim} · {reqItem.gender === 'PUTRA' ? 'Putra' : 'Putri'} · Angk. {reqItem.cohort}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-xs">
                            <p className="font-medium text-slate-800">{reqItem.studyProgramName}</p>
                            <p className="text-slate-500">{reqItem.dormitoryName}</p>
                          </td>
                          <td className="px-3 py-3 text-center font-bold text-[#093F69] tabular-nums">
                            {formatScoreId(displayAvg)}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {displayPredicate ? (
                              <StatusText
                                status={displayPredicate}
                                label={displayPredicate}
                                tone={predicateTone(displayPredicate)}
                              />
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-xs text-slate-600">
                            {reqItem.documentNumber ? (
                              <p className="font-mono font-semibold text-slate-900">{reqItem.documentNumber}</p>
                            ) : (
                              <p className="text-slate-400">Nomor terbit saat disahkan</p>
                            )}
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {reqItem.status === 'DISAHKAN' && reqItem.signedAt
                                ? `Disahkan: ${formatDateTimeWita(reqItem.signedAt)}`
                                : `Diajukan: ${formatDateTimeWita(reqItem.requestedAt)}`}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-center">
                            {reqItem.status === 'MENUNGGU_PENGESAHAN' ? (
                              <StatusText status="MENUNGGU_PENGESAHAN" label="Menunggu Mudir" tone="warning" />
                            ) : reqItem.status === 'DISAHKAN' ? (
                              <StatusText status="DISAHKAN" label="Disahkan" tone="success" />
                            ) : (
                              <StatusText status="DITOLAK" label="Dikembalikan" tone="danger" />
                            )}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {docModel ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc(docModel)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Pratinjau
                                </button>
                              ) : null}
                              {isMudir && reqItem.status !== 'DISAHKAN' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openSignModal([reqItem.id])}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#093F69] text-white text-xs font-semibold hover:bg-[#073153]"
                                  >
                                    <PenTool className="w-3.5 h-3.5" />
                                    Sahkan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectTarget(reqItem);
                                      setRejectNote('');
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                                    title="Kembalikan permohonan"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : null}
                              {reqItem.status === 'DISAHKAN' && docModel ? (
                                <button
                                  type="button"
                                  disabled={downloadingPdf}
                                  onClick={() => handleDownloadSignedDocPdf(docModel)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#007B4B] text-white text-xs font-semibold hover:bg-[#00633c]"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  PDF
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* =================================================================== */}
      {/* TAB 2: INPUT & IMPOR NILAI (ADMIN / SUPER ADMIN ONLY)               */}
      {/* =================================================================== */}
      {safeActiveTab === 'input' && isAdmin ? (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#093F69]">
                  Pengisian Nilai Evaluasi Akhir &amp; Impor Massal Excel
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Unduh berkas Excel yang telah memuat daftar mahasantri beserta kolom komponen evaluasi aktif, isi nilai pada Excel, lalu impor kembali ke aplikasi — atau isi langsung pada tabel di bawah.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleDownloadScoreTemplate}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#093F69] text-[#093F69] text-sm font-semibold hover:bg-[#093F69]/5 transition"
                >
                  <Download className="w-4 h-4" />
                  Unduh Excel Pengisian Nilai
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0076BA] text-white text-sm font-semibold hover:bg-[#005f99] transition"
                >
                  <Upload className="w-4 h-4" />
                  Impor Nilai dari Excel
                </button>
                {dirtyStudentIds.length > 0 ? (
                  <button
                    type="button"
                    disabled={savingAllDrafts}
                    onClick={handleSaveAllDrafts}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#007B4B] text-white text-sm font-semibold hover:bg-[#00633c] disabled:opacity-60 transition"
                  >
                    <Save className="w-4 h-4" />
                    Simpan Semua ({dirtyStudentIds.length})
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <div className="relative min-w-[220px] flex-1 max-w-xs">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setInputPage(1);
                    }}
                    placeholder="Cari nama atau NIM mahasantri..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0076BA]/30"
                  />
                </div>
                <select
                  value={genderFilter}
                  onChange={(e) => {
                    setGenderFilter(e.target.value as 'ALL' | 'PUTRA' | 'PUTRI');
                    setInputPage(1);
                  }}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Putra &amp; Putri</option>
                  <option value="PUTRA">Putra Saja</option>
                  <option value="PUTRI">Putri Saja</option>
                </select>
                <select
                  value={cohortFilter}
                  onChange={(e) => {
                    setCohortFilter(e.target.value);
                    setInputPage(1);
                  }}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Angkatan</option>
                  {cohorts.map((c) => (
                    <option key={c} value={c}>
                      Angkatan {c}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs text-slate-500">
                Halaman {safeInputPage} dari {totalInputPages} ({filteredInputRows.length} mahasantri)
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-700">
                  <tr>
                    <th className="px-3 py-3 text-left min-w-[200px]">Mahasantri</th>
                    {activeSubjects.map((subj) => (
                      <th key={subj.id} className="px-2.5 py-3 text-center min-w-[110px]">
                        <div>{subj.name}</div>
                        <div className="text-[10px] font-normal text-slate-500 normal-case">
                          Lulus ≥ {formatScoreId(subj.passingScore)}
                        </div>
                      </th>
                    ))}
                    <th className="px-3 py-3 text-center w-24">Rata-Rata</th>
                    <th className="px-3 py-3 text-center w-28">Predikat</th>
                    <th className="px-3 py-3 text-center w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pagedInputRows.map(({ student }) => {
                    const liveScores = getEffectiveStudentScores(student.id);
                    const liveEval = evaluateStudentFinalExam(allSubjects, liveScores);
                    const isDirty = Boolean(drafts[student.id]);
                    return (
                      <tr key={student.id} className={isDirty ? 'bg-amber-50/40' : 'hover:bg-slate-50/60'}>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-slate-900">{student.fullName}</p>
                          <p className="text-xs text-slate-500 font-mono">
                            {student.nim} · {student.gender === 'PUTRA' ? 'Putra' : 'Putri'}
                          </p>
                        </td>
                        {activeSubjects.map((subj) => {
                          const strVal = getDraftValue(student.id, subj.id);
                          const parsed = parseExamScoreInput(strVal);
                          const invalid = !parsed.ok;
                          const numVal = parsed.ok ? parsed.value : null;
                          const status = getSubjectPassStatus(numVal, subj.passingScore);
                          return (
                            <td key={subj.id} className="px-2 py-2 text-center">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={strVal}
                                placeholder="-"
                                aria-label={`Nilai ${subj.name} ${student.fullName}`}
                                onChange={(e) => setDraftValue(student.id, subj.id, e.target.value)}
                                className={`w-20 px-2 py-1.5 text-center text-sm font-medium tabular-nums border rounded-md focus:outline-none focus:ring-2 ${
                                  invalid
                                    ? 'border-rose-500 bg-rose-50 text-rose-700 focus:ring-rose-200'
                                    : 'border-slate-300 bg-white focus:ring-[#0076BA]/30'
                                }`}
                              />
                              <div
                                className={`text-[10px] mt-0.5 font-medium ${
                                  invalid
                                    ? 'text-rose-600'
                                    : status === 'LULUS'
                                      ? 'text-[#007B4B]'
                                      : status === 'TIDAK_LULUS'
                                        ? 'text-[#E12632]'
                                        : 'text-slate-400'
                                }`}
                              >
                                {invalid ? '0–100' : formatSubjectPassLabel(status)}
                              </div>
                            </td>
                          );
                        })}
                        <td className="px-3 py-2.5 text-center font-bold text-[#093F69] tabular-nums">
                          {formatScoreId(liveEval.averageScore)}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {liveEval.predicate ? (
                            <StatusText
                              status={liveEval.predicate}
                              label={liveEval.predicate}
                              tone={predicateTone(liveEval.predicate)}
                            />
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            disabled={savingStudentId === student.id}
                            onClick={() => handleSaveSingleStudentScore(student)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition ${
                              isDirty
                                ? 'bg-[#093F69] text-white hover:bg-[#073153]'
                                : 'border border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <Save className="w-3.5 h-3.5" />
                            {savingStudentId === student.id ? '...' : 'Simpan'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalInputPages > 1 ? (
              <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={safeInputPage <= 1}
                  onClick={() => setInputPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-md border border-slate-300 font-medium text-slate-700 disabled:opacity-40 hover:bg-slate-50"
                >
                  Sebelumnya
                </button>
                <span className="text-slate-600">
                  Halaman {safeInputPage} / {totalInputPages}
                </span>
                <button
                  type="button"
                  disabled={safeInputPage >= totalInputPages}
                  onClick={() => setInputPage((p) => Math.min(totalInputPages, p + 1))}
                  className="px-3 py-1.5 rounded-md border border-slate-300 font-medium text-slate-700 disabled:opacity-40 hover:bg-slate-50"
                >
                  Berikutnya
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* =================================================================== */}
      {/* TAB 3: KELOLA KOMPONEN EVALUASI (ADMIN / SUPER ADMIN ONLY)          */}
      {/* =================================================================== */}
      {safeActiveTab === 'mapel' && isAdmin ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-[#093F69]">Daftar Komponen Evaluasi Akhir</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Administrator dapat mengubah nama komponen evaluasi, batas kelulusan (bawaan 69,5), status aktif, atau menghapus komponen evaluasi sewaktu-waktu.
              </p>
            </div>
            <div className="divide-y divide-slate-200">
              {allSubjects.map((subj, idx) => {
                const edit = getSubjectDraft(subj);
                const changed =
                  edit.name !== subj.name ||
                  edit.code !== subj.code ||
                  edit.passingScore !== String(subj.passingScore) ||
                  edit.active !== subj.active;
                return (
                  <div key={subj.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                    <span className="text-xs font-bold text-slate-400 w-6 tabular-nums">{idx + 1}.</span>
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Nama Komponen Evaluasi
                        </label>
                        <input
                          type="text"
                          value={edit.name}
                          onChange={(e) =>
                            setSubjectEdits((prev) => ({
                              ...prev,
                              [subj.id]: { ...edit, name: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Kode Singkat
                        </label>
                        <input
                          type="text"
                          value={edit.code}
                          onChange={(e) =>
                            setSubjectEdits((prev) => ({
                              ...prev,
                              [subj.id]: { ...edit, code: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg uppercase"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Batas Kelulusan
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={edit.passingScore}
                          onChange={(e) =>
                            setSubjectEdits((prev) => ({
                              ...prev,
                              [subj.id]: { ...edit, passingScore: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 sm:pt-4">
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer mr-1">
                        <input
                          type="checkbox"
                          checked={edit.active}
                          onChange={(e) =>
                            setSubjectEdits((prev) => ({
                              ...prev,
                              [subj.id]: { ...edit, active: e.target.checked },
                            }))
                          }
                          className="rounded border-slate-300 text-[#093F69]"
                        />
                        Aktif
                      </label>
                      <button
                        type="button"
                        disabled={!changed || savingSubjectId === subj.id}
                        onClick={() => handleSaveSubject(subj)}
                        className="px-3 py-1.5 rounded-lg bg-[#093F69] text-white text-xs font-semibold disabled:opacity-40 hover:bg-[#073153]"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        disabled={allSubjects.length <= 1}
                        onClick={() => setDeleteTarget(subj)}
                        title="Hapus Komponen Evaluasi"
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <form onSubmit={handleAddSubject} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
              <h3 className="text-base font-bold text-[#093F69] flex items-center gap-2">
                <Plus className="w-4 h-4" />
                Tambah Komponen Evaluasi Baru
              </h3>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Komponen Evaluasi <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                  placeholder="Contoh: Bahasa Arab / Akhlak Tasawuf"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Singkat</label>
                  <input
                    type="text"
                    value={newSubjectCode}
                    onChange={(e) => setNewSubjectCode(e.target.value)}
                    placeholder="ARAB"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Batas Kelulusan</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newSubjectPassing}
                    onChange={(e) => setNewSubjectPassing(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingSubjectId === 'NEW'}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#093F69] text-white text-sm font-semibold hover:bg-[#073153] disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                Tambahkan Komponen Evaluasi
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-bold text-[#093F69] mb-2.5">
                Pedoman Konversi Predikat &amp; Kelulusan Otomatis
              </h3>
              <p className="text-xs text-slate-600 mb-3">
                Setiap komponen evaluasi dengan capaian nilai <strong className="text-slate-900">≥ 69,5</strong> ditetapkan berstatus <strong className="text-[#007B4B]">Lulus</strong>, sedangkan <strong className="text-slate-900">&lt; 69,5</strong> ditetapkan <strong className="text-[#E12632]">Tidak Lulus</strong>.
              </p>
              <div className="space-y-1.5 text-xs">
                {PREDICATE_REFERENCE.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between px-3 py-1.5 rounded-md bg-slate-50 border border-slate-200"
                  >
                    <span className={`font-bold ${item.tone}`}>{item.label}</span>
                    <span className="text-slate-700 tabular-nums">{item.range}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* =================================================================== */}
      {/* TAB 4: DATA WISUDA MAHASANTRI (SERTIFIKAT WISUDA EXCEL)             */}
      {/* =================================================================== */}
      {safeActiveTab === 'wisuda' && canViewWisuda ? (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#093F69]">
                  Pengunduhan Data Sertifikat Wisuda Mahasantri
                </h2>
                <p className="text-xs text-slate-600 mt-1 max-w-3xl">
                  Berkas Excel disusun sebagai landasan pengisian sertifikat wisuda: mencakup Nama Lengkap, NIM, Jenis Kelamin, Tempat &amp; Tanggal Lahir, Program Studi, Fakultas, Nama Ayah, Nama Ibu, Nilai &amp; Status Kelulusan otomatis (≥ 69,5) per komponen evaluasi, Nilai Rata-Rata Evaluasi Akhir, dan Predikat.
                </p>
              </div>
              <button
                type="button"
                disabled={exporting || filteredWisudaRows.length === 0}
                onClick={handleDownloadWisudaExcel}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#007B4B] text-white text-sm font-semibold hover:bg-[#00633c] disabled:opacity-50 transition shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Unduh Excel Data Wisuda ({filteredWisudaRows.length})
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-slate-200">
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Pilihan Kelompok Unduhan
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: 'PUTRA_PUTRI', label: 'Putra & Putri' },
                      { key: 'PUTRA', label: 'Putra Saja' },
                      { key: 'PUTRI', label: 'Putri Saja' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setWisudaGenderChoice(opt.key)}
                      className={`px-2.5 py-2 rounded-lg text-xs font-semibold border transition ${
                        wisudaGenderChoice === opt.key
                          ? 'bg-[#093F69] text-white border-[#093F69]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {wisudaGenderChoice === 'PUTRA_PUTRI' ? (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Otomatis dipisah menjadi 2 sheet rapi: <strong>Wisuda Putra</strong> &amp; <strong>Wisuda Putri</strong>.
                  </p>
                ) : null}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Angkatan</label>
                <select
                  value={wisudaCohort}
                  onChange={(e) => setWisudaCohort(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Angkatan</option>
                  {cohorts.map((c) => (
                    <option key={c} value={c}>
                      Angkatan {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Status Pembinaan</label>
                <select
                  value={wisudaStatus}
                  onChange={(e) => setWisudaStatus(e.target.value as typeof wisudaStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Aktif &amp; Alumni</option>
                  <option value="AKTIF">Mahasantri Aktif</option>
                  <option value="ALUMNI">Alumni</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Filter Hasil Ujian</label>
                <select
                  value={wisudaPassFilter}
                  onChange={(e) => setWisudaPassFilter(e.target.value as typeof wisudaPassFilter)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Peserta</option>
                  <option value="LULUS_SEMUA">Lulus Semua Mapel</option>
                  <option value="SUDAH_DINILAI">Sudah Ada Nilai</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative max-w-xs flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={wisudaSearch}
                  onChange={(e) => setWisudaSearch(e.target.value)}
                  placeholder="Cari nama, NIM, prodi, atau fakultas..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <p className="text-xs text-slate-600">
                Pratinjau Data Wisuda: <strong>{filteredWisudaRows.length}</strong> mahasantri
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 uppercase">
                  <tr>
                    <th className="px-3 py-3 text-center">No.</th>
                    <th className="px-3 py-3 text-left min-w-[180px]">Nama Lengkap &amp; NIM</th>
                    <th className="px-3 py-3 text-center">JK</th>
                    <th className="px-3 py-3 text-left min-w-[160px]">Tempat &amp; Tanggal Lahir</th>
                    <th className="px-3 py-3 text-left min-w-[180px]">Prodi &amp; Fakultas</th>
                    <th className="px-3 py-3 text-left min-w-[160px]">Nama Ayah / Ibu</th>
                    {activeSubjects.map((subj) => (
                      <th key={subj.id} className="px-2.5 py-3 text-center min-w-[95px]">
                        {subj.code || subj.name}
                      </th>
                    ))}
                    <th className="px-3 py-3 text-center">Rata-Rata</th>
                    <th className="px-3 py-3 text-center">Predikat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredWisudaRows.length === 0 ? (
                    <tr>
                      <td colSpan={8 + activeSubjects.length} className="px-4 py-10 text-center text-slate-500">
                        Belum ada data mahasantri sesuai filter wisuda.
                      </td>
                    </tr>
                  ) : (
                    filteredWisudaRows.slice(0, 50).map(({ student, evaluation, facultyName, prodiName }, idx) => (
                      <tr key={student.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 text-center text-slate-500 tabular-nums">{idx + 1}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-slate-900">{student.fullName}</p>
                          <p className="font-mono text-[11px] text-slate-500">{student.nim}</p>
                        </td>
                        <td className="px-3 py-2.5 text-center font-medium text-slate-700">
                          {student.gender === 'PUTRA' ? 'Putra' : 'Putri'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{student.birthPlaceDate || '-'}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-slate-800">{prodiName}</p>
                          <p className="text-[11px] text-slate-500">{facultyName}</p>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          <p>Ayah: {student.fatherName || '-'}</p>
                          <p className="text-slate-500">Ibu: {student.motherName || '-'}</p>
                        </td>
                        {activeSubjects.map((subj) => {
                          const res = evaluation.subjectResults[subj.id];
                          const val = res?.score ?? null;
                          const status = res?.status ?? 'BELUM_DINILAI';
                          return (
                            <td key={subj.id} className="px-2.5 py-2.5 text-center">
                              <div className="font-semibold text-slate-900 tabular-nums">
                                {formatScoreId(val)}
                              </div>
                              <div
                                className={`text-[10px] font-medium ${
                                  status === 'LULUS'
                                    ? 'text-[#007B4B]'
                                    : status === 'TIDAK_LULUS'
                                      ? 'text-[#E12632]'
                                      : 'text-slate-400'
                                }`}
                              >
                                {formatSubjectPassLabel(status)}
                              </div>
                            </td>
                          );
                        })}
                        <td className="px-3 py-2.5 text-center font-bold text-[#093F69] tabular-nums">
                          {formatScoreId(evaluation.averageScore)}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {evaluation.predicate ? (
                            <StatusText
                              status={evaluation.predicate}
                              label={evaluation.predicate}
                              tone={predicateTone(evaluation.predicate)}
                            />
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {filteredWisudaRows.length > 50 ? (
              <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-600">
                Menampilkan 50 baris pertama di pratinjau. Klik tombol <strong>Unduh Excel Data Wisuda</strong> untuk mendapatkan seluruh {filteredWisudaRows.length} data lengkap.
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* =================================================================== */}
      {/* MODAL PRATINJAU IMPOR EXCEL NILAI                                   */}
      {/* =================================================================== */}
      <Modal
        open={Boolean(importPreview)}
        onClose={() => setImportPreview(null)}
        title={`Pratinjau Impor Nilai Excel — ${importFileName}`}
        maxWidth="max-w-4xl"
      >
        {importPreview ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <p className="text-xs text-emerald-700 font-medium">Baris Siap Disimpan</p>
                <p className="text-xl font-bold text-emerald-900 tabular-nums">
                  {importPreview.items.length}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
                <p className="text-xs text-blue-700 font-medium">Kolom Mata Ujian Dikenali</p>
                <p className="text-xl font-bold text-blue-900 tabular-nums">
                  {matchedImportSubjects.length} / {activeSubjects.length}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                <p className="text-xs text-amber-800 font-medium">Baris Peringatan / Dilewati</p>
                <p className="text-xl font-bold text-amber-900 tabular-nums">
                  {importPreview.errors.length}
                </p>
              </div>
            </div>

            {importPreview.errors.length > 0 ? (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1 max-h-36 overflow-y-auto">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Catatan Validasi ({importPreview.errors.length})
                </p>
                {importPreview.errors.slice(0, 15).map((errMsg, i) => (
                  <p key={i}>{errMsg}</p>
                ))}
              </div>
            ) : null}

            {importPreview.items.length > 0 ? (
              <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-72">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left">NIM</th>
                      <th className="px-3 py-2 text-left">Nama Mahasantri</th>
                      {matchedImportSubjects.map((s) => (
                        <th key={s.id} className="px-2 py-2 text-center">
                          {s.code || s.name}
                        </th>
                      ))}
                      <th className="px-2.5 py-2 text-center">Rata-Rata</th>
                      <th className="px-2.5 py-2 text-center">Predikat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {importPreview.items.slice(0, 25).map((row) => (
                      <tr key={row.studentId}>
                        <td className="px-3 py-2 font-mono">{row.nim}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{row.studentName}</td>
                        {matchedImportSubjects.map((s) => (
                          <td key={s.id} className="px-2 py-2 text-center tabular-nums">
                            {formatScoreId(row.scores[s.id] ?? null)}
                          </td>
                        ))}
                        <td className="px-2.5 py-2 text-center font-bold text-[#093F69] tabular-nums">
                          {formatScoreId(row.averageScore)}
                        </td>
                        <td className="px-2.5 py-2 text-center font-semibold">{row.predicate || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={importing || importPreview.items.length === 0}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#093F69] text-white text-sm font-semibold hover:bg-[#073153] disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {importing ? 'Menyimpan...' : `Simpan ${importPreview.items.length} Nilai`}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL KONFIRMASI HAPUS KOMPONEN EVALUASI                            */}
      {/* =================================================================== */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Komponen Evaluasi Akhir"
        maxWidth="max-w-sm"
      >
        {deleteTarget ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-700">
              Apakah Anda yakin ingin menghapus komponen evaluasi <strong>{deleteTarget.name}</strong>? Rata-rata dan predikat seluruh mahasantri akan otomatis dihitung ulang berdasarkan komponen evaluasi yang tersisa.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingSubjectId === deleteTarget.id}
                onClick={handleDeleteSubject}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL PENGESAHAN TTD RESMI MUDIR (TUNGGAL ATAU MASSAL)              */}
      {/* =================================================================== */}
      <Modal
        open={Boolean(signModalRequestIds && signModalRequestIds.length > 0)}
        onClose={() => setSignModalRequestIds(null)}
        title={`Pengesahan Tanda Tangan Resmi Mudir (${signModalRequestIds?.length ?? 0} Dokumen)`}
        maxWidth="max-w-lg"
      >
        {signModalRequestIds && signModalRequestIds.length > 0 ? (
          <div className="space-y-4 text-sm text-slate-700">
            <p>
              Anda akan mengesahkan dan membubuhkan tanda tangan resmi pada{' '}
              <strong>{signModalRequestIds.length} dokumen Kartu Hasil Evaluasi Akhir Pembinaan Mahasantri</strong> secara sekaligus.
            </p>
            <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
              {signModalRequestIds.map((id) => {
                const reqItem = transcriptRequests.find((r) => r.id === id);
                if (!reqItem) return null;
                const matchedRow = evaluatedRows.find((r) => r.student.id === reqItem.studentId);
                const liveAvg = matchedRow?.evaluation.averageScore ?? reqItem.averageScore;
                const livePred = matchedRow?.evaluation.predicate ?? reqItem.predicate;
                return (
                  <div key={id} className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {reqItem.studentName}{' '}
                      <span className="font-mono font-normal text-slate-500">({reqItem.nim})</span>
                    </span>
                    <span className="font-semibold text-[#093F69] tabular-nums">
                      {formatScoreId(liveAvg)} · {livePred || '-'}
                    </span>
                  </div>
                );
              })}
            </div>
            <SignatureModePicker user={user} value={signatureMode} onChange={setSignatureMode} />
            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setSignModalRequestIds(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={signingBatch}
                onClick={handleConfirmMudirSign}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#093F69] text-white text-sm font-semibold hover:bg-[#073153] disabled:opacity-60"
              >
                <PenTool className="w-4 h-4" />
                {signingBatch
                  ? 'Mengesahkan...'
                  : `Sahkan & Bubuhkan TTD (${signModalRequestIds.length})`}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL KEMBALIKAN PERMOHONAN PENGESAHAN (MUDIR)                      */}
      {/* =================================================================== */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Kembalikan Permohonan Pengesahan Dokumen"
        maxWidth="max-w-md"
      >
        {rejectTarget ? (
          <div className="space-y-4 text-sm text-slate-700">
            <p>
              Kembalikan permohonan pengesahan <strong>{rejectTarget.studentName}</strong> ({rejectTarget.nim})? Mahasantri akan menerima catatan dan dapat mengajukan kembali setelah perbaikan.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Mudir (Opsional)
              </label>
              <textarea
                rows={3}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="Contoh: Mohon konfirmasi ulang nilai BTQ kepada operator Ma’had."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0076BA]/30"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={rejecting}
                onClick={handleConfirmMudirReject}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60"
              >
                {rejecting ? 'Memproses...' : 'Kembalikan Permohonan'}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL PRATINJAU DOKUMEN RESMI (STAFF / MUDIR)                       */}
      {/* =================================================================== */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title="Pratinjau Dokumen Resmi Kartu Hasil Evaluasi Akhir"
        maxWidth="max-w-4xl"
      >
        {previewDoc ? (
          <div className="space-y-4">
            <FinalExamTranscriptView doc={previewDoc} inst={dataset.institution} />
            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
              {previewDoc.isOfficial ? (
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={() => handleDownloadSignedDocPdf(previewDoc)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#093F69] text-white text-sm font-semibold hover:bg-[#073153] disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  {downloadingPdf ? 'Menyiapkan PDF...' : 'Unduh Dokumen Resmi (PDF)'}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
