import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import type {
  FinalExamSubject,
  FinalExamTranscriptRequest,
  InstitutionSettings,
  Student,
} from '../types/simahad';
import { formatDateWita } from './domainLogic';
import {
  formatSubjectPassLabel,
  type EvaluatedFinalExam,
} from './finalExam';
import { verificationUrl } from './letterDocument';

export interface FinalExamTranscriptDocModel {
  documentNumber: string;
  verificationCode?: string;
  signedAtIso: string;
  coachingYear: string;
  studentName: string;
  nim: string;
  genderLabel: string;
  birthPlaceDate: string;
  studyProgramName: string;
  facultyName: string;
  dormitoryName: string;
  cohort: string;
  rows: Array<{
    no: number;
    subjectName: string;
    passingScore: number;
    score: number | null;
    statusLabel: string;
    passed: boolean;
  }>;
  averageScore: number | null;
  predicate: string;
  passedAll: boolean;
  passedCount: number;
  totalSubjects: number;
  signer: {
    name: string;
    title: string;
    nip?: string;
    signatureDataUrl?: string | null;
  } | null;
  signatureMode: 'QR' | 'TTD' | null;
  isOfficial: boolean;
}

function fmtScore(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
}

function imageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  return /^data:image\/png/i.test(dataUrl) ? 'PNG' : 'JPEG';
}

export function buildFinalExamTranscriptDoc(params: {
  student: Student;
  facultyName: string;
  studyProgramName: string;
  dormitoryName: string;
  subjects: FinalExamSubject[];
  evaluation: EvaluatedFinalExam;
  request: FinalExamTranscriptRequest | null | undefined;
  institution: InstitutionSettings;
}): FinalExamTranscriptDocModel {
  const { student, facultyName, studyProgramName, dormitoryName, subjects, evaluation, request, institution } = params;
  const activeSubjects = subjects.filter((s) => s.active).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const isOfficial = Boolean(request && request.status === 'DISAHKAN' && request.signer);

  return {
    documentNumber: request?.documentNumber || '……/KHE-MH/……/……',
    verificationCode: isOfficial ? request?.verificationCode : undefined,
    signedAtIso: request?.signedAt || new Date().toISOString(),
    coachingYear: institution.activeCoachingYear || new Date().getFullYear().toString(),
    studentName: student.fullName,
    nim: student.nim,
    genderLabel: student.gender === 'PUTRA' ? 'Laki-Laki (Putra)' : 'Perempuan (Putri)',
    birthPlaceDate: student.birthPlaceDate || '-',
    studyProgramName: studyProgramName || '-',
    facultyName: facultyName || '-',
    dormitoryName: dormitoryName || '-',
    cohort: student.cohort || '-',
    rows: activeSubjects.map((subj, idx) => {
      const res = evaluation.subjectResults[subj.id];
      const status = res?.status ?? 'BELUM_DINILAI';
      return {
        no: idx + 1,
        subjectName: subj.name,
        passingScore: subj.passingScore,
        score: res?.score ?? null,
        statusLabel: formatSubjectPassLabel(status),
        passed: status === 'LULUS',
      };
    }),
    averageScore: evaluation.averageScore,
    predicate: evaluation.predicate,
    passedAll: evaluation.passedAll,
    passedCount: evaluation.passedCount,
    totalSubjects: activeSubjects.length,
    signer: isOfficial && request?.signer ? request.signer : null,
    signatureMode: isOfficial ? request?.signatureMode ?? 'QR' : null,
    isOfficial,
  };
}

/**
 * Menghasilkan dan mengunduh dokumen resmi A4 PDF:
 * KARTU HASIL EVALUASI AKHIR PEMBINAAN MAHASANTRI (KHE / Transkrip Nilai Ma'had)
 * lengkap dengan Kop UPT. Ma'had Al-Jami'ah UIN Kendari dan Tanda Tangan Resmi Mudir.
 */
export async function downloadFinalExamTranscriptPdf(
  doc: FinalExamTranscriptDocModel,
  inst: InstitutionSettings
): Promise<void> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const left = 20;
  const right = pageW - 20;
  const contentW = right - left;

  // 1. KOP RESMI KEMENTERIAN AGAMA / UIN KENDARI / UPT. MA'HAD AL-JAMI'AH
  if (inst.logoDataUrl && /^data:image\/(png|jpe?g)/i.test(inst.logoDataUrl)) {
    try {
      pdf.addImage(inst.logoDataUrl, imageFormat(inst.logoDataUrl), left, 12, 22, 22);
    } catch {
      /* logo opsional */
    }
  }
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('times', 'bold');
  pdf.setFontSize(10.5);
  pdf.text('KEMENTERIAN AGAMA REPUBLIK INDONESIA', pageW / 2, 16.5, { align: 'center' });
  pdf.setFontSize(12.5);
  pdf.setTextColor(9, 63, 105);
  pdf.text(inst.parentInstitution.toUpperCase(), pageW / 2, 22.5, { align: 'center' });
  pdf.setFontSize(11.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(inst.unitName.toUpperCase(), pageW / 2, 28, { align: 'center' });
  pdf.setFont('times', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(71, 85, 105);
  pdf.text(inst.address, pageW / 2, 33, { align: 'center' });
  pdf.text(`Telp. ${inst.phone}  |  Email: ${inst.email}  |  Laman: ${inst.website}`, pageW / 2, 37.2, {
    align: 'center',
  });
  pdf.setDrawColor(9, 63, 105);
  pdf.setLineWidth(0.8);
  pdf.line(left, 40.5, right, 40.5);
  pdf.setLineWidth(0.25);
  pdf.line(left, 41.7, right, 41.7);

  // 2. JUDUL DOKUMEN RESMI
  let y = 50;
  pdf.setTextColor(9, 63, 105);
  pdf.setFont('times', 'bold');
  pdf.setFontSize(12.5);
  const titleText = 'KARTU HASIL EVALUASI AKHIR PEMBINAAN MAHASANTRI';
  pdf.text(titleText, pageW / 2, y, { align: 'center' });
  const titleW = pdf.getTextWidth(titleText);
  pdf.setLineWidth(0.35);
  pdf.line(pageW / 2 - titleW / 2, y + 1.2, pageW / 2 + titleW / 2, y + 1.2);

  y += 6;
  pdf.setTextColor(30, 41, 59);
  pdf.setFont('times', 'normal');
  pdf.setFontSize(10);
  pdf.text(`Nomor: ${doc.documentNumber}  ·  Tahun Pembinaan ${doc.coachingYear}`, pageW / 2, y, { align: 'center' });

  // 3. IDENTITAS MAHASANTRI (2 KOLOM RAPI)
  y += 10;
  pdf.setFontSize(10);
  const leftMeta: Array<[string, string]> = [
    ['Nama Lengkap', doc.studentName],
    ['Nomor Induk Mahasiswa', doc.nim],
    ['Jenis Kelamin', doc.genderLabel],
    ['Tempat, Tanggal Lahir', doc.birthPlaceDate],
  ];
  const rightMeta: Array<[string, string]> = [
    ['Fakultas', doc.facultyName],
    ['Program Studi', doc.studyProgramName],
    ['Asrama Pembinaan', doc.dormitoryName],
    ['Angkatan', doc.cohort],
  ];

  const colMid = left + contentW / 2 + 2;
  const metaStartY = y;
  let yLeft = metaStartY;
  for (const [label, val] of leftMeta) {
    pdf.setFont('times', 'normal');
    pdf.setTextColor(71, 85, 105);
    pdf.text(label, left, yLeft);
    pdf.text(':', left + 38, yLeft);
    pdf.setFont('times', 'bold');
    pdf.setTextColor(15, 23, 42);
    const wrapped = pdf.splitTextToSize(val, contentW / 2 - 43) as string[];
    wrapped.forEach((line, i) => pdf.text(line, left + 40.5, yLeft + i * 4.8));
    yLeft += Math.max(5.5, wrapped.length * 4.8 + 1);
  }

  let yRight = metaStartY;
  for (const [label, val] of rightMeta) {
    pdf.setFont('times', 'normal');
    pdf.setTextColor(71, 85, 105);
    pdf.text(label, colMid, yRight);
    pdf.text(':', colMid + 31, yRight);
    pdf.setFont('times', 'bold');
    pdf.setTextColor(15, 23, 42);
    const wrapped = pdf.splitTextToSize(val, right - (colMid + 33.5)) as string[];
    wrapped.forEach((line, i) => pdf.text(line, colMid + 33.5, yRight + i * 4.8));
    yRight += Math.max(5.5, wrapped.length * 4.8 + 1);
  }

  y = Math.max(yLeft, yRight) + 5;

  // 4. TABEL DAFTAR NILAI CAPAIAN EVALUASI AKHIR
  const colWidths = [12, 74, 28, 24, contentW - (12 + 74 + 28 + 24)];
  const colX = [
    left,
    left + colWidths[0],
    left + colWidths[0] + colWidths[1],
    left + colWidths[0] + colWidths[1] + colWidths[2],
    left + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3],
  ];

  const headerH = 9;
  pdf.setFillColor(9, 63, 105);
  pdf.rect(left, y, contentW, headerH, 'F');
  pdf.setFont('times', 'bold');
  pdf.setFontSize(9.5);
  pdf.setTextColor(255, 255, 255);
  pdf.text('No.', colX[0] + colWidths[0] / 2, y + 5.8, { align: 'center' });
  pdf.text('Komponen Evaluasi Akhir', colX[1] + 3, y + 5.8);
  pdf.text('Batas Kelulusan', colX[2] + colWidths[2] / 2, y + 5.8, { align: 'center' });
  pdf.text('Nilai Perolehan', colX[3] + colWidths[3] / 2, y + 5.8, { align: 'center' });
  pdf.text('Status Kelulusan', colX[4] + colWidths[4] / 2, y + 5.8, { align: 'center' });
  y += headerH;

  pdf.setDrawColor(203, 213, 225);
  pdf.setLineWidth(0.25);

  for (let i = 0; i < doc.rows.length; i++) {
    const r = doc.rows[i];
    const nameLines = pdf.splitTextToSize(r.subjectName, colWidths[1] - 6) as string[];
    const rowH = Math.max(8, nameLines.length * 4.6 + 3.4);
    if (i % 2 === 1) {
      pdf.setFillColor(248, 250, 252);
      pdf.rect(left, y, contentW, rowH, 'F');
    }
    pdf.rect(left, y, contentW, rowH, 'S');
    for (let c = 1; c < colX.length; c++) {
      pdf.line(colX[c], y, colX[c], y + rowH);
    }

    const midY = y + rowH / 2 + 1.3;
    pdf.setFont('times', 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(51, 65, 85);
    pdf.text(String(r.no), colX[0] + colWidths[0] / 2, midY, { align: 'center' });

    pdf.setFont('times', 'normal');
    pdf.setTextColor(15, 23, 42);
    nameLines.forEach((line, idx) => {
      pdf.text(line, colX[1] + 3, y + 5 + idx * 4.6);
    });

    pdf.setTextColor(71, 85, 105);
    pdf.text(`>= ${fmtScore(r.passingScore)}`, colX[2] + colWidths[2] / 2, midY, { align: 'center' });

    pdf.setFont('times', 'bold');
    pdf.setTextColor(9, 63, 105);
    pdf.text(fmtScore(r.score), colX[3] + colWidths[3] / 2, midY, { align: 'center' });

    if (r.statusLabel === 'Lulus') pdf.setTextColor(0, 123, 75);
    else if (r.statusLabel === 'Tidak Lulus') pdf.setTextColor(225, 38, 50);
    else pdf.setTextColor(100, 116, 139);
    pdf.text(r.statusLabel, colX[4] + colWidths[4] / 2, midY, { align: 'center' });

    y += rowH;
  }

  // Baris Ringkasan Rata-Rata & Predikat
  const sumH = 9.5;
  pdf.setFillColor(241, 245, 249);
  pdf.rect(left, y, contentW, sumH, 'FD');
  pdf.line(colX[3], y, colX[3], y + sumH);
  pdf.line(colX[4], y, colX[4], y + sumH);
  pdf.setFont('times', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(9, 63, 105);
  pdf.text('Nilai Rata-Rata Evaluasi Akhir & Predikat Kelulusan', colX[3] - 3, y + 6.2, { align: 'right' });
  pdf.text(fmtScore(doc.averageScore), colX[3] + colWidths[3] / 2, y + 6.2, { align: 'center' });
  pdf.text(doc.predicate || 'Belum Dinilai', colX[4] + colWidths[4] / 2, y + 6.2, { align: 'center' });
  y += sumH;

  // Baris Keputusan Kelulusan Keseluruhan
  const decH = 8.5;
  pdf.setFillColor(255, 255, 255);
  pdf.rect(left, y, contentW, decH, 'S');
  pdf.setFont('times', 'bold');
  pdf.setFontSize(9.5);
  pdf.setTextColor(51, 65, 85);
  pdf.text('Keputusan Kelulusan Keseluruhan :', left + 3, y + 5.6);
  const overallText =
    doc.averageScore === null
      ? 'BELUM DINILAI'
      : doc.passedAll
        ? `LULUS (${doc.passedCount} dari ${doc.totalSubjects} komponen evaluasi memenuhi batas kelulusan)`
        : `BELUM MEMENUHI SYARAT KELULUSAN (${doc.passedCount} dari ${doc.totalSubjects} komponen lulus)`;
  pdf.setTextColor(doc.passedAll ? 0 : 185, doc.passedAll ? 123 : 28, doc.passedAll ? 75 : 28);
  pdf.text(overallText, left + 62, y + 5.6);
  y += decH + 5;

  // 5. KETERANGAN RENTANG PREDIKAT RINGKAS
  pdf.setFont('times', 'italic');
  pdf.setFontSize(8.5);
  pdf.setTextColor(71, 85, 105);
  pdf.text(
    "Keterangan Predikat: Mumtaz (>= 94,5) · Jayyid Jiddan (89,5–94,4) · Jayyid (79,5–89,4) · Maqbul (69,5–79,4) · Dhaif (29,5–69,4) · Mubtadi' (< 29,5).",
    left,
    y
  );
  y += 10;

  // 6. BLOK TANDA TANGAN RESMI MUDIR MA'HAD
  if (y + 52 > pageH - 18) {
    pdf.addPage();
    y = 24;
  }
  const sigX = pageW - 86;
  pdf.setFont('times', 'normal');
  pdf.setFontSize(10.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(`Kendari, ${formatDateWita(doc.signedAtIso)}`, sigX, y);
  y += 5.5;
  const signerTitleLines = pdf.splitTextToSize(doc.signer?.title ?? inst.leaderTitle, 66) as string[];
  signerTitleLines.forEach((line) => {
    pdf.text(line, sigX, y);
    y += 5;
  });

  const markTop = y + 1;
  if (doc.signer && doc.signatureMode === 'TTD' && doc.signer.signatureDataUrl) {
    try {
      pdf.addImage(doc.signer.signatureDataUrl, imageFormat(doc.signer.signatureDataUrl), sigX, markTop, 42, 18);
    } catch {
      /* tanda tangan rusak */
    }
  } else if (doc.signer && doc.signatureMode === 'QR' && doc.verificationCode) {
    const qr = await QRCode.toDataURL(verificationUrl(doc.verificationCode), { margin: 0, width: 240 });
    pdf.addImage(qr, 'PNG', sigX, markTop, 21, 21);
  }

  y = markTop + 24;
  pdf.setFont('times', 'bold');
  pdf.setFontSize(10.5);
  const signerName = doc.signer?.name ?? '( ......................................... )';
  pdf.text(signerName, sigX, y);
  const nameW = pdf.getTextWidth(signerName);
  pdf.setLineWidth(0.3);
  pdf.setDrawColor(15, 23, 42);
  pdf.line(sigX, y + 1, sigX + nameW, y + 1);
  y += 5.2;
  pdf.setFont('times', 'normal');
  pdf.setFontSize(9.5);
  const signerNip = doc.signer?.nip ?? '';
  if (signerNip) {
    pdf.text(`NIP. ${signerNip}`, sigX, y);
  }

  // Watermark bila masih draf
  if (!doc.isOfficial) {
    pdf.setFontSize(54);
    pdf.setTextColor(226, 232, 240);
    pdf.text('BELUM DISAHKAN', pageW / 2, pageH / 2, { align: 'center', angle: 30 });
  }

  // Footer verifikasi elektronik
  if (doc.verificationCode) {
    pdf.setFont('times', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text(
      `Dokumen resmi elektronik SIMA’HAD UPT. Ma’had Al-Jami’ah UIN Kendari · Kode Verifikasi: ${doc.verificationCode} · ${verificationUrl(doc.verificationCode)}`,
      pageW / 2,
      pageH - 10,
      { align: 'center' }
    );
  }

  const safeNim = doc.nim.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeName = doc.studentName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
  pdf.save(`KHE_Resmi_Mahad_${safeNim}_${safeName}.pdf`);
}
