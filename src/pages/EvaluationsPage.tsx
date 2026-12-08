import React, { useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Archive, Download, FileText, LockOpen, MessageCircle, Printer, Save, Search } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { EmptyState, InstitutionLogo, LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import {
  canEditEvaluationRecord,
  canTransitionEvaluationStatus,
  canUnlockEvaluationRecord,
  formatDateWita,
} from '../lib/domainLogic';
import { ReligiousSummaryPanel } from '../components/ReligiousSummaryPanel';
import { ParentWhatsAppNotifyModal } from '../components/ParentWhatsAppNotifyModal';
import { buildParentWaRecipientsFromStudent, type ParentCoachingWaPlan } from '../lib/whatsapp';
import {
  extractDistinctEvaluationPeriods,
  filterEvaluationRecords,
  getStudentCrossSemesterHistory,
} from '../lib/featureHelpers';
import type { EvaluationRecord, EvaluationStatus } from '../types/simahad';

export default function EvaluationsPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [selectedEval, setSelectedEval] = useState<EvaluationRecord | null>(null);
  const [editModalEval, setEditModalEval] = useState<EvaluationRecord | null>(null);
  const [scoreDraft, setScoreDraft] = useState<Record<string, string>>({});
  const [noteDraft, setNoteDraft] = useState('');
  const [recDraft, setRecDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [periodFilter, setPeriodFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [waPlan, setWaPlan] = useState<ParentCoachingWaPlan | null>(null);

  const periodOptions = useMemo(
    () =>
      dataset
        ? extractDistinctEvaluationPeriods(dataset.evaluationRecords, dataset.institution.activePeriod)
        : [],
    [dataset]
  );

  const filteredEvaluations = useMemo(() => {
    if (!dataset) return [];
    return filterEvaluationRecords(dataset.evaluationRecords, {
      period: periodFilter,
      status: statusFilter,
      query: searchQuery,
    });
  }, [dataset, periodFilter, statusFilter, searchQuery]);

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const isCoachingEvaluator = user.role === 'PENGASUH' || user.role === 'PIMPINAN';
  const totalWeight = dataset.evaluationIndicators.filter((i) => i.active).reduce((a, b) => a + b.weight, 0);
  const selectedStudentHistory = selectedEval
    ? getStudentCrossSemesterHistory(dataset.evaluationRecords, selectedEval.studentId)
    : [];

  function openEditModal(ev: EvaluationRecord) {
    const initial: Record<string, string> = {};
    dataset!.evaluationIndicators.forEach((ind) => {
      const val = ev.scores[ind.id];
      initial[ind.id] = val === null || val === undefined ? '' : String(val);
    });
    setScoreDraft(initial);
    setNoteDraft(ev.publicNote || '');
    setRecDraft(ev.recommendation || '');
    setEditModalEval(ev);
  }

  function openWaPlanFromEvaluation(ev: EvaluationRecord) {
    const stu = dataset!.students.find((s) => s.id === ev.studentId);
    if (!stu) {
      pushToast('error', 'Data kontak orang tua mahasantri tidak ditemukan.');
      return;
    }
    const scoreSummary =
      ev.finalScore !== null ? `Nilai Akhir: ${ev.finalScore} (${ev.predicate}).` : 'Evaluasi pembinaan dalam pemantauan.';
    setWaPlan({
      category: 'EVALUASI',
      studentId: stu.id,
      studentName: stu.fullName,
      nim: stu.nim,
      actorName: user!.fullName,
      actorRoleLabel: user!.roleLabel,
      title: `LHPM Periode ${ev.periodName}`,
      note: [scoreSummary, ev.publicNote].filter(Boolean).join('\n'),
      recommendation: ev.recommendation,
      dateLabel: formatDateWita(ev.updatedAt),
      recipients: buildParentWaRecipientsFromStudent(stu),
    });
  }

  async function handleSaveScores(e: React.FormEvent) {
    e.preventDefault();
    if (!editModalEval) return;
    setSubmitting(true);
    try {
      const parsed: Record<string, number | null> = {};
      for (const ind of dataset!.evaluationIndicators) {
        const raw = (scoreDraft[ind.id] ?? '').trim();
        parsed[ind.id] = raw === '' ? null : Number(raw);
      }
      const res = await apiFetch<{ evaluation: EvaluationRecord; parentWhatsapp?: ParentCoachingWaPlan | null }>('/api/evaluations/save', {
        method: 'POST',
        body: JSON.stringify({
          studentId: editModalEval.studentId,
          scores: parsed,
          publicNote: noteDraft,
          recommendation: recDraft,
        }),
      });
      await refreshState();
      setEditModalEval(null);
      pushToast('success', 'Nilai evaluasi pembinaan berhasil disimpan.');
      if (res.parentWhatsapp) {
        setWaPlan(res.parentWhatsapp);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan evaluasi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTransition(ev: EvaluationRecord, nextStatus: EvaluationStatus) {
    setSubmitting(true);
    try {
      const res = await apiFetch<{ evaluation: EvaluationRecord }>(`/api/evaluations/${ev.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({ nextStatus }),
      });
      await refreshState();
      if (selectedEval?.id === ev.id) setSelectedEval(res.evaluation);
      pushToast('success', `Status LHPM ${ev.studentName} diubah menjadi ${nextStatus}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengubah status evaluasi.');
    } finally {
      setSubmitting(false);
    }
  }

  function exportLhpmPdf(ev: EvaluationRecord) {
    const inst = dataset!.institution;
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    pdf.setFontSize(11);
    pdf.setFont('times', 'bold');
    pdf.text(inst.parentInstitution.toUpperCase(), 105, 16, { align: 'center' });
    pdf.setFontSize(12);
    pdf.text(inst.unitName.toUpperCase(), 105, 22, { align: 'center' });
    pdf.setFontSize(8.5);
    pdf.setFont('times', 'normal');
    pdf.text(`${inst.address} · Telp. ${inst.phone}`, 105, 27, { align: 'center' });
    pdf.line(15, 31, 195, 31);

    pdf.setFontSize(12);
    pdf.setFont('times', 'bold');
    pdf.text('LAPORAN HASIL PEMBINAAN MAHASANTRI (LHPM)', 105, 40, { align: 'center' });
    pdf.setFontSize(9);
    pdf.setFont('times', 'normal');
    pdf.text(`Periode Pembinaan: ${ev.periodName}`, 105, 45, { align: 'center' });

    autoTable(pdf, {
      startY: 52,
      theme: 'plain',
      styles: { font: 'times', fontSize: 9, cellPadding: 1.5 },
      body: [
        ['Nama Lengkap', `: ${ev.studentName}`, 'Asrama / Kamar', `: ${ev.dormitoryName} (${ev.roomNumber})`],
        ['NIM', `: ${ev.nim}`, 'Status Dokumen', `: ${ev.status}`],
        ['Fakultas / Prodi', `: ${ev.facultyName} / ${ev.studyProgramName}`, 'Kehadiran', `: ${ev.attendanceSummary.percentage}% (H:${ev.attendanceSummary.hadir} I:${ev.attendanceSummary.izin} A:${ev.attendanceSummary.alpa})`],
      ],
    });

    const indicatorRows = dataset!.evaluationIndicators.map((ind, idx) => {
      const score = ev.scores[ind.id];
      return [
        String(idx + 1),
        ind.name,
        `${ind.weight}%`,
        score === null || score === undefined ? 'Belum Dinilai' : String(score),
      ];
    });

    autoTable(pdf, {
      startY: 76,
      head: [['No', 'Komponen Evaluasi Pembinaan', 'Bobot', 'Capaian Nilai']],
      body: [
        ...indicatorRows,
        ['', 'NILAI AKHIR PEMBINAAN & PREDIKAT', '100%', ev.finalScore === null ? 'Belum Dinilai' : `${ev.finalScore} (${ev.predicate})`],
      ],
      headStyles: { fillColor: [0, 95, 153] },
      styles: { font: 'times', fontSize: 9 },
    });

    const afterTableY = (pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 155;
    pdf.setFont('times', 'bold');
    pdf.text('Catatan Pembinaan:', 15, afterTableY + 10);
    pdf.setFont('times', 'normal');
    pdf.text(pdf.splitTextToSize(ev.publicNote || '-', 180), 15, afterTableY + 15);

    pdf.setFont('times', 'bold');
    pdf.text('Rekomendasi:', 15, afterTableY + 30);
    pdf.setFont('times', 'normal');
    pdf.text(pdf.splitTextToSize(ev.recommendation || '-', 180), 15, afterTableY + 35);

    pdf.setFontSize(8);
    pdf.setTextColor(100);
    pdf.text(
      'Catatan: LHPM merupakan dokumen evaluasi nonakademik Ma’had Al-Jami’ah dan bukan pengganti Kartu Hasil Studi (KHS) akademik.',
      15,
      afterTableY + 50
    );
    pdf.setTextColor(0);
    pdf.setFontSize(9);
    pdf.text(`Kendari, ${formatDateWita(ev.updatedAt)}`, 135, afterTableY + 62);
    pdf.text(inst.leaderTitle, 135, afterTableY + 67);
    pdf.text('(Ruang Pengesahan Resmi)', 135, afterTableY + 84);
    pdf.setFont('times', 'bold');
    pdf.text(inst.leaderName, 135, afterTableY + 91);
    pdf.setFont('times', 'normal');
    pdf.text(`NIP. ${inst.leaderNip}`, 135, afterTableY + 96);

    pdf.save(`LHPM_${ev.nim}_${ev.studentName.replace(/\s+/g, '_')}.pdf`);
    pushToast('success', 'Dokumen LHPM (PDF A4) berhasil diunduh.');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Evaluasi Pembinaan &amp; LHPM</h1>
          <p className="text-xs text-[#64748B]">
            Alur: Draft → Verifikasi → Finalisasi → Publikasi → Arsip · Total bobot indikator aktif: <strong className="text-[#005F99] tabular-nums">{totalWeight}%</strong> · LHPM bukan KHS akademik.
          </p>
        </div>
      </div>

      {/* Rubric Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 no-print">
        <p className="text-xs font-semibold text-[#1E293B] mb-2">Komponen &amp; Bobot Penilaian Aktif (Wajib 100%)</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          {dataset.evaluationIndicators.map((ind) => (
            <div key={ind.id} className="p-2.5 bg-[#F8FAFC] border border-slate-200 rounded-lg">
              <p className="font-mono font-bold text-[#005F99] tabular-nums">{ind.weight}%</p>
              <p className="font-medium text-[#1E293B] leading-snug mt-0.5">{ind.name}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Cross-Semester Archive Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 no-print">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama mahasantri, NIM, asrama, atau semester..."
            aria-label="Cari data evaluasi mahasantri"
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
          />
        </div>
        <div className="md:col-span-4">
          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            aria-label="Filter periode atau arsip semester"
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Periode (Arsip Lintas Semester)</option>
            {periodOptions.map((period) => (
              <option key={period} value={period}>
                {period}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter status alur evaluasi"
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Status ({dataset.evaluationRecords.length})</option>
            <option value="DRAFT">Draft</option>
            <option value="TERVERIFIKASI">Terverifikasi</option>
            <option value="FINAL">Final</option>
            <option value="DIPUBLIKASIKAN">Dipublikasikan</option>
            <option value="ARSIP">Arsip Semester</option>
          </select>
        </div>
      </div>

      {filteredEvaluations.length === 0 ? (
        <EmptyState
          title="Belum ada hasil evaluasi yang sesuai"
          description={
            user.role === 'MAHASANTRI'
              ? 'Laporan Hasil Pembinaan Mahasantri (LHPM) akan tampil di sini setelah diverifikasi dan dipublikasikan oleh UPT. Ma’had.'
              : 'Tidak ada data evaluasi pada filter periode atau pencarian yang dipilih.'
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto no-print">
          <table className="w-full text-left border-collapse min-w-[900px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#64748B]">
                <th className="py-2.5 px-3">NIM / Mahasantri</th>
                <th className="py-2.5 px-3">Periode / Semester</th>
                <th className="py-2.5 px-3">Asrama &amp; Kamar</th>
                <th className="py-2.5 px-3">Kehadiran</th>
                <th className="py-2.5 px-3">Nilai Akhir</th>
                <th className="py-2.5 px-3">Status Alur</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEvaluations.map((ev) => {
                const editable = canEditEvaluationRecord(user.role, ev.status);
                return (
                  <tr key={ev.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-[#1E293B]">{ev.studentName}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">{ev.nim}</p>
                    </td>
                    <td className="py-2.5 px-3 text-[#1E293B] font-medium whitespace-nowrap">
                      {ev.periodName}
                    </td>
                    <td className="py-2.5 px-3 text-[#64748B]">
                      {ev.dormitoryName} · <span className="font-mono text-[#1E293B]">{ev.roomNumber}</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">{ev.attendanceSummary.percentage}%</td>
                    <td className="py-2.5 px-3">
                      {ev.finalScore === null ? (
                        <span className="text-[#64748B] italic">Belum Dinilai</span>
                      ) : (
                        <span className="font-mono font-bold text-[#005F99] tabular-nums">
                          {ev.finalScore} <span className="font-sans font-normal text-[#64748B]">({ev.predicate})</span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3"><StatusText status={ev.status} /></td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {isCoachingEvaluator && editable && (
                          <button
                            type="button"
                            onClick={() => openEditModal(ev)}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#1E293B] border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            Input Nilai
                          </button>
                        )}
                        {canTransitionEvaluationStatus(user, ev.status, 'TERVERIFIKASI') && ev.finalScore !== null && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleTransition(ev, 'TERVERIFIKASI')}
                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0075BA] rounded-lg"
                          >
                            Verifikasi
                          </button>
                        )}
                        {canTransitionEvaluationStatus(user, ev.status, 'FINAL') && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleTransition(ev, 'FINAL')}
                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#005F99] rounded-lg"
                          >
                            Finalisasi
                          </button>
                        )}
                        {canTransitionEvaluationStatus(user, ev.status, 'DIPUBLIKASIKAN') && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleTransition(ev, 'DIPUBLIKASIKAN')}
                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#16A34A] rounded-lg"
                          >
                            Publikasikan
                          </button>
                        )}
                        {canTransitionEvaluationStatus(user, ev.status, 'ARSIP') && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleTransition(ev, 'ARSIP')}
                            title="Arsipkan LHPM semester ini"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#64748B] border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            <Archive className="w-3.5 h-3.5" /> Arsipkan
                          </button>
                        )}
                        {canUnlockEvaluationRecord(user.role, ev.status) && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleTransition(ev, 'DRAFT')}
                            title="Buka kembali kunci evaluasi ke status Draf (khusus Admin & Super Admin)"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#B45309] border border-amber-300 bg-amber-50 rounded-lg hover:bg-amber-100 whitespace-nowrap"
                          >
                            <LockOpen className="w-3.5 h-3.5" /> Buka Kunci ke Draf
                          </button>
                        )}
                        {isCoachingEvaluator && (
                          <button
                            type="button"
                            onClick={() => openWaPlanFromEvaluation(ev)}
                            title="Kirim laporan pembinaan ke WhatsApp Orang Tua"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-[#15803D] whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WA Ortu
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedEval(ev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#005F99] border border-[#005F99]/30 rounded-lg hover:bg-[#005F99] hover:text-white transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5" /> LHPM A4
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

      {/* Input Evaluation Modal */}
      <Modal
        open={Boolean(editModalEval)}
        title={editModalEval ? `Input Evaluasi: ${editModalEval.studentName}` : ''}
        subtitle="Kosongkan kolom jika indikator belum dinilai (dibedakan dari nilai 0)."
        onClose={() => setEditModalEval(null)}
      >
        <form onSubmit={handleSaveScores} className="space-y-4 text-xs">
          {editModalEval && <ReligiousSummaryPanel dataset={dataset} studentId={editModalEval.studentId} variant="compact" />}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {dataset.evaluationIndicators.map((ind) => (
              <div key={ind.id}>
                <label className="block font-medium mb-1">
                  {ind.name} ({ind.weight}%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="Belum dinilai"
                  value={scoreDraft[ind.id] ?? ''}
                  onChange={(e) => setScoreDraft({ ...scoreDraft, [ind.id]: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                />
              </div>
            ))}
          </div>
          <div>
            <label className="block font-medium mb-1">Catatan Pembinaan (Layak Publikasi pada LHPM)</label>
            <textarea
              rows={2}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Rekomendasi Pembinaan</label>
            <textarea
              rows={2}
              value={recDraft}
              onChange={(e) => setRecDraft(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditModalEval(null)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg"
            >
              <Save className="w-3.5 h-3.5" /> Simpan Nilai
            </button>
          </div>
        </form>
      </Modal>

      {/* Official LHPM A4 Preview & Export Modal */}
      <Modal
        open={Boolean(selectedEval)}
        title="Pratinjau Cetak A4 — Laporan Hasil Pembinaan Mahasantri (LHPM)"
        onClose={() => setSelectedEval(null)}
        maxWidth="max-w-3xl"
      >
        {selectedEval && (
          <div className="space-y-5">
            {selectedStudentHistory.length > 1 && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 no-print">
                <p className="text-[11px] font-semibold text-[#093F69]">
                  Arsip &amp; Perbandingan Lintas Semester ({selectedStudentHistory.length} Periode)
                </p>
                <div className="flex flex-wrap gap-2">
                  {selectedStudentHistory.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedEval(item)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                        item.id === selectedEval.id
                          ? 'bg-[#005F99] text-white border-[#005F99]'
                          : 'bg-white text-[#1E293B] border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {item.periodName} · {item.finalScore !== null ? `${item.finalScore} (${item.predicate})` : 'Belum Dinilai'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 no-print">
              {isCoachingEvaluator && (
                <button
                  type="button"
                  onClick={() => openWaPlanFromEvaluation(selectedEval)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-[#15803D]"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Kabari Orang Tua (WA)
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E293B] border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak A4
              </button>
              <button
                type="button"
                onClick={() => exportLhpmPdf(selectedEval)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
              >
                <Download className="w-3.5 h-3.5" /> Export PDF (A4)
              </button>
            </div>

            <div className="print-a4-sheet bg-white border border-slate-300 rounded-lg p-8 space-y-6 text-xs text-[#1E293B]">
              {/* Official Institutional Letterhead */}
              <div className="flex items-center gap-4 pb-4 border-b-2 border-[#005F99]">
                <InstitutionLogo logoDataUrl={dataset.institution.logoDataUrl} size="lg" />
                <div className="text-center flex-1">
                  <p className="text-xs font-semibold tracking-wide text-[#64748B]">KEMENTERIAN AGAMA REPUBLIK INDONESIA</p>
                  <p className="text-sm font-bold text-[#093F69]">{dataset.institution.parentInstitution.toUpperCase()}</p>
                  <p className="text-sm font-bold text-[#005F99]">{dataset.institution.unitName.toUpperCase()}</p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    {dataset.institution.address} · Telp. {dataset.institution.phone}
                  </p>
                </div>
              </div>

              <div className="text-center space-y-1">
                <h2 className="text-base font-bold text-[#093F69]">LAPORAN HASIL PEMBINAAN MAHASANTRI (LHPM)</h2>
                <p className="text-xs text-[#64748B]">Periode Pembinaan: {selectedEval.periodName}</p>
              </div>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-2 border-y border-slate-200 py-3">
                <div><dt className="inline text-[#64748B]">Nama Lengkap: </dt><dd className="inline font-semibold">{selectedEval.studentName}</dd></div>
                <div><dt className="inline text-[#64748B]">Asrama / Kamar: </dt><dd className="inline font-semibold">{selectedEval.dormitoryName} ({selectedEval.roomNumber})</dd></div>
                <div><dt className="inline text-[#64748B]">NIM: </dt><dd className="inline font-mono font-semibold">{selectedEval.nim}</dd></div>
                <div><dt className="inline text-[#64748B]">Kehadiran: </dt><dd className="inline font-mono font-semibold">{selectedEval.attendanceSummary.percentage}% (H:{selectedEval.attendanceSummary.hadir} · I:{selectedEval.attendanceSummary.izin} · A:{selectedEval.attendanceSummary.alpa})</dd></div>
                <div className="col-span-2"><dt className="inline text-[#64748B]">Fakultas / Prodi: </dt><dd className="inline font-medium">{selectedEval.facultyName} — {selectedEval.studyProgramName}</dd></div>
              </dl>

              <table className="w-full text-left border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-[#005F99] text-white">
                    <th className="p-2 border border-slate-300 w-10">No</th>
                    <th className="p-2 border border-slate-300">Komponen Evaluasi Pembinaan</th>
                    <th className="p-2 border border-slate-300 text-right w-20">Bobot</th>
                    <th className="p-2 border border-slate-300 text-right w-28">Capaian</th>
                  </tr>
                </thead>
                <tbody>
                  {dataset.evaluationIndicators.map((ind, idx) => {
                    const val = selectedEval.scores[ind.id];
                    return (
                      <tr key={ind.id}>
                        <td className="p-2 border border-slate-300 text-center tabular-nums">{idx + 1}</td>
                        <td className="p-2 border border-slate-300">{ind.name}</td>
                        <td className="p-2 border border-slate-300 text-right font-mono tabular-nums">{ind.weight}%</td>
                        <td className="p-2 border border-slate-300 text-right font-mono tabular-nums">
                          {val === null || val === undefined ? 'Belum Dinilai' : val}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={2} className="p-2 border border-slate-300">Nilai Akhir &amp; Predikat Pembinaan</td>
                    <td className="p-2 border border-slate-300 text-right font-mono">100%</td>
                    <td className="p-2 border border-slate-300 text-right font-mono text-[#005F99]">
                      {selectedEval.finalScore === null ? 'Belum Dinilai' : `${selectedEval.finalScore} · ${selectedEval.predicate}`}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="space-y-2">
                <div>
                  <p className="font-semibold">Catatan Pembinaan:</p>
                  <p className="text-[#64748B] leading-relaxed">{selectedEval.publicNote || '-'}</p>
                </div>
                <div>
                  <p className="font-semibold">Rekomendasi:</p>
                  <p className="text-[#64748B] leading-relaxed">{selectedEval.recommendation || '-'}</p>
                </div>
              </div>

              <div className="pt-4 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6">
                <p className="text-[10px] text-[#64748B] max-w-sm leading-relaxed">
                  Dokumen ini adalah Laporan Hasil Pembinaan Mahasantri nonakademik di lingkungan UPT. Ma’had Al-Jami’ah UIN Kendari. LHPM bukan Kartu Hasil Studi akademik dan tidak digunakan untuk mengubah IPK mahasiswa.
                </p>
                <div className="text-left min-w-[200px] space-y-1">
                  <p>Kendari, {formatDateWita(selectedEval.updatedAt)}</p>
                  <p>{dataset.institution.leaderTitle}</p>
                  <div className="h-14 flex items-center text-[10px] text-slate-400 italic">
                    [Ruang Pengesahan &amp; Tanda Tangan Resmi]
                  </div>
                  <p className="font-bold underline">{dataset.institution.leaderName}</p>
                  <p className="font-mono text-[11px]">NIP. {dataset.institution.leaderNip}</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ParentWhatsAppNotifyModal plan={waPlan} onClose={() => setWaPlan(null)} />
    </div>
  );
}
