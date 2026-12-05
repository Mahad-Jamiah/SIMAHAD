import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import type {
  InstitutionSettings,
  LetterRecipient,
  LetterRecord,
  LetterSigner,
  PermissionRequest,
  SignatureMode,
  SimahadDataset,
  Student,
} from '../types/simahad';
import { formatDateTimeWita, formatDateWita } from './domainLogic';
import { fillLetterTemplate, getOfficialLetterType } from './letterAdministration';

/**
 * Model dokumen surat yang sama untuk pratinjau HTML dan berkas PDF,
 * sehingga tampilan di layar dan hasil unduhan selalu sejalan.
 */
export interface LetterDocModel {
  layout: 'DINAS' | 'KETERANGAN' | 'IZIN';
  title: string;
  number: string;
  attachmentNote?: string;
  subject?: string;
  recipient?: LetterRecipient;
  dateIso: string;
  /** Baris identitas penanda tangan (surat keterangan). */
  signerRows?: Array<[string, string]>;
  intro?: string;
  rows: Array<[string, string]>;
  paragraphs: string[];
  islamicGreeting: boolean;
  signer: LetterSigner | null;
  signatureMode: SignatureMode | null;
  verificationCode?: string;
  isDraft: boolean;
}

export function verificationUrl(code: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/verifikasi/${code}`;
}

function studentRows(dataset: SimahadDataset, student: Student | undefined, fallback: { name: string; nim: string }): Array<[string, string]> {
  const rows: Array<[string, string]> = [
    ['Nama', student?.fullName ?? fallback.name],
    ['NIM', student?.nim ?? fallback.nim],
  ];
  if (student) {
    const prodi = dataset.studyPrograms.find((p) => p.id === student.studyProgramId)?.name;
    const dorm = dataset.dormitories.find((d) => d.id === student.dormitoryId)?.name;
    const room = dataset.rooms.find((r) => r.id === student.roomId)?.roomNumber;
    if (prodi) rows.push(['Program Studi', prodi]);
    if (dorm) rows.push(['Asrama / Kamar', room ? `${dorm} / Kamar ${room}` : dorm]);
  }
  return rows;
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function buildPermitLetterDoc(perm: PermissionRequest, dataset: SimahadDataset): LetterDocModel | null {
  const letter = perm.permitLetter;
  if (!letter) return null;
  const student = dataset.students.find((s) => s.id === perm.studentId);
  const rows = studentRows(dataset, student, { name: perm.studentName, nim: perm.nim });
  rows.push(
    ['Jenis Izin', perm.type],
    ['Keperluan', perm.reason],
    ['Tujuan', perm.destination || '-'],
    ['Masa Izin', `${formatDateTimeWita(perm.startTime)} s.d. ${formatDateTimeWita(perm.endTime)}`],
    ['Kontak Selama Izin', perm.contactDuringLeave || '-']
  );
  return {
    layout: 'IZIN',
    title: 'SURAT IZIN',
    number: letter.number,
    dateIso: letter.issuedAt,
    intro: `Yang bertanda tangan di bawah ini, ${letter.signer.title}, memberikan izin kepada mahasantri:`,
    rows,
    paragraphs: [
      'Mahasantri yang bersangkutan wajib kembali ke asrama paling lambat pada akhir masa izin di atas dan melapor kepada Pengasuh/Musyrif(ah) atau Mudabbir/Mudabbirah. Keterlambatan kembali akan dicatat sebagai bahan pembinaan.',
      'Demikian surat izin ini diberikan untuk dipergunakan sebagaimana mestinya.',
    ],
    islamicGreeting: false,
    signer: letter.signer,
    signatureMode: letter.signatureMode,
    verificationCode: letter.verificationCode,
    isDraft: false,
  };
}

export function buildOfficialLetterDoc(letter: LetterRecord, dataset: SimahadDataset): LetterDocModel {
  const inst = dataset.institution;
  const catalog = getOfficialLetterType(letter.type);
  const student = letter.studentId ? dataset.students.find((s) => s.id === letter.studentId) : undefined;
  const hasStudent = Boolean(letter.studentId);
  const rows = hasStudent ? studentRows(dataset, student, { name: letter.studentName ?? '-', nim: letter.studentNim ?? '-' }) : [];
  const bodyText = letter.body?.trim() || fillLetterTemplate(catalog?.bodyTemplate ?? '', student ?? (hasStudent ? { fullName: letter.studentName ?? '', nim: letter.studentNim ?? '' } : null));
  const issued = letter.status === 'DITERBITKAN';
  const signer: LetterSigner | null = letter.signer ?? null;
  const number = letter.letterNumber && !/^DRAFT-/i.test(letter.letterNumber) ? letter.letterNumber : '……/……/……/……';

  if (catalog?.layout === 'KETERANGAN') {
    return {
      layout: 'KETERANGAN',
      title: letter.type.toUpperCase(),
      number,
      dateIso: letter.issuedAt || letter.createdAt,
      signerRows: [
        ['Nama', signer?.name ?? inst.leaderName],
        ['Jabatan', signer?.title ?? inst.leaderTitle],
        ['NIP', signer?.nip || (signer ? '-' : inst.leaderNip)],
      ],
      intro: 'Dengan ini menerangkan bahwa:',
      rows,
      paragraphs: [
        ...splitParagraphs(bodyText),
        `Surat keterangan ini diberikan untuk keperluan: ${letter.subject}.`,
        'Demikian surat keterangan ini dibuat untuk dipergunakan sebagaimana mestinya.',
      ],
      islamicGreeting: false,
      signer,
      signatureMode: letter.signatureMode ?? null,
      verificationCode: letter.verificationCode,
      isDraft: !issued,
    };
  }

  return {
    layout: 'DINAS',
    title: letter.type,
    number,
    attachmentNote: letter.attachmentNote || '-',
    subject: letter.subject,
    recipient: letter.recipient,
    dateIso: letter.issuedAt || letter.createdAt,
    rows,
    paragraphs: [
      ...splitParagraphs(bodyText),
      'Demikian surat ini kami sampaikan. Atas perhatian dan kerja samanya, kami ucapkan terima kasih.',
    ],
    islamicGreeting: true,
    signer,
    signatureMode: letter.signatureMode ?? null,
    verificationCode: letter.verificationCode,
    isDraft: !issued,
  };
}

function imageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  return /^data:image\/png/i.test(dataUrl) ? 'PNG' : 'JPEG';
}

/** Membuat dan mengunduh PDF surat (A4) dari model dokumen. */
export async function downloadLetterPdf(doc: LetterDocModel, inst: InstitutionSettings, fileBaseName: string): Promise<void> {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const left = 24;
  const width = pageW - left * 2;
  let y = 0;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 20) {
      pdf.addPage();
      y = 22;
    }
  };

  // Kop surat
  if (inst.logoDataUrl && /^data:image\/(png|jpe?g)/i.test(inst.logoDataUrl)) {
    try {
      pdf.addImage(inst.logoDataUrl, imageFormat(inst.logoDataUrl), 20, 13, 22, 22);
    } catch {
      /* logo opsional */
    }
  }
  pdf.setFont('times', 'bold');
  pdf.setFontSize(11);
  pdf.text('KEMENTERIAN AGAMA REPUBLIK INDONESIA', pageW / 2, 17, { align: 'center' });
  pdf.setFontSize(13);
  pdf.text(inst.parentInstitution.toUpperCase(), pageW / 2, 23, { align: 'center' });
  pdf.setFontSize(12);
  pdf.text(inst.unitName.toUpperCase(), pageW / 2, 29, { align: 'center' });
  pdf.setFont('times', 'normal');
  pdf.setFontSize(9);
  pdf.text(inst.address, pageW / 2, 34, { align: 'center' });
  pdf.text(`Telp. ${inst.phone} | Email: ${inst.email} | Website: ${inst.website}`, pageW / 2, 38.5, { align: 'center' });
  pdf.setLineWidth(0.7);
  pdf.line(20, 42, pageW - 20, 42);
  pdf.setLineWidth(0.2);
  pdf.line(20, 43.2, pageW - 20, 43.2);

  pdf.setFontSize(11);
  y = 52;

  const writeParagraph = (text: string, indent = 0) => {
    const lines = pdf.splitTextToSize(text, width - indent) as string[];
    for (const line of lines) {
      ensureSpace(6);
      pdf.text(line, left + indent, y);
      y += 5.5;
    }
    y += 2;
  };

  const writeRows = (rows: Array<[string, string]>, labelWidth = 42) => {
    for (const [label, value] of rows) {
      const lines = pdf.splitTextToSize(value, width - 8 - labelWidth - 4) as string[];
      ensureSpace(lines.length * 5.5);
      pdf.text(label, left + 8, y);
      pdf.text(':', left + 8 + labelWidth, y);
      lines.forEach((line, i) => pdf.text(line, left + 8 + labelWidth + 3, y + i * 5.5));
      y += lines.length * 5.5;
    }
    y += 3;
  };

  if (doc.layout === 'DINAS') {
    const metaRows: Array<[string, string]> = [
      ['Nomor', doc.number],
      ['Lampiran', doc.attachmentNote || '-'],
      ['Perihal', doc.subject || doc.title],
    ];
    pdf.text(`Kendari, ${formatDateWita(doc.dateIso)}`, pageW - left, y, { align: 'right' });
    for (const [label, value] of metaRows) {
      const lines = pdf.splitTextToSize(value, width - 30 - 60) as string[];
      pdf.text(label, left, y);
      pdf.text(':', left + 20, y);
      if (label === 'Perihal') pdf.setFont('times', 'bold');
      lines.forEach((line, i) => pdf.text(line, left + 23, y + i * 5.5));
      pdf.setFont('times', 'normal');
      y += lines.length * 5.5;
    }
    y += 6;
    if (doc.recipient?.to) {
      pdf.text('Kepada Yth.', left, y);
      y += 5.5;
      for (const line of [doc.recipient.to, doc.recipient.institution].filter(Boolean)) {
        const wrapped = pdf.splitTextToSize(line, width / 1.6) as string[];
        wrapped.forEach((w) => {
          pdf.text(w, left, y);
          y += 5.5;
        });
      }
      pdf.text(`di –`, left, y);
      y += 5.5;
      pdf.text(`    ${doc.recipient.place || 'Tempat'}`, left, y);
      y += 9;
    }
    if (doc.islamicGreeting) {
      pdf.setFont('times', 'italic');
      writeParagraph('Assalamu’alaikum Warahmatullahi Wabarakatuh');
      pdf.setFont('times', 'normal');
    }
    const [first, ...rest] = doc.paragraphs;
    if (first) writeParagraph(first);
    if (doc.rows.length) writeRows(doc.rows, 32);
    rest.forEach((p) => writeParagraph(p));
    if (doc.islamicGreeting) {
      pdf.setFont('times', 'italic');
      writeParagraph('Wassalamu’alaikum Warahmatullahi Wabarakatuh');
      pdf.setFont('times', 'normal');
    }
  } else {
    pdf.setFont('times', 'bold');
    pdf.setFontSize(12);
    pdf.text(doc.title, pageW / 2, y, { align: 'center' });
    const titleW = pdf.getTextWidth(doc.title);
    pdf.setLineWidth(0.3);
    pdf.line(pageW / 2 - titleW / 2, y + 1, pageW / 2 + titleW / 2, y + 1);
    pdf.setFont('times', 'normal');
    pdf.setFontSize(11);
    y += 6;
    pdf.text(`Nomor: ${doc.number}`, pageW / 2, y, { align: 'center' });
    y += 11;
    if (doc.signerRows) {
      writeParagraph('Yang bertanda tangan di bawah ini:');
      writeRows(doc.signerRows);
    }
    if (doc.intro) writeParagraph(doc.intro);
    writeRows(doc.rows);
    doc.paragraphs.forEach((p) => writeParagraph(p));
  }

  // Blok tanda tangan
  ensureSpace(52);
  y += 4;
  const sigX = pageW - 88;
  if (doc.layout !== 'DINAS') {
    pdf.text(`Kendari, ${formatDateWita(doc.dateIso)}`, sigX, y);
    y += 5.5;
  }
  const titleLines = pdf.splitTextToSize(doc.signer?.title ?? inst.leaderTitle, 68) as string[];
  titleLines.forEach((line) => {
    pdf.text(line, sigX, y);
    y += 5.5;
  });
  const markTop = y;
  if (doc.signer && doc.signatureMode === 'TTD' && doc.signer.signatureDataUrl) {
    try {
      pdf.addImage(doc.signer.signatureDataUrl, imageFormat(doc.signer.signatureDataUrl), sigX, markTop, 42, 18);
    } catch {
      /* gambar rusak: biarkan ruang kosong */
    }
  } else if (doc.signer && doc.signatureMode === 'QR' && doc.verificationCode) {
    const qr = await QRCode.toDataURL(verificationUrl(doc.verificationCode), { margin: 0, width: 240 });
    pdf.addImage(qr, 'PNG', sigX, markTop, 20, 20);
  }
  y = markTop + 25;
  pdf.setFont('times', 'bold');
  pdf.text(doc.signer?.name ?? '( ......................................... )', sigX, y);
  pdf.setFont('times', 'normal');
  y += 5.5;
  const nip = doc.signer ? doc.signer.nip : '';
  if (nip) pdf.text(`NIP. ${nip}`, sigX, y);

  if (doc.verificationCode) {
    pdf.setFontSize(8);
    pdf.setTextColor(100);
    pdf.text(
      `Dokumen elektronik SIMA’HAD. Verifikasi keaslian: ${verificationUrl(doc.verificationCode)} (kode ${doc.verificationCode})`,
      pageW / 2,
      pageH - 10,
      { align: 'center' }
    );
    pdf.setTextColor(0);
  }
  if (doc.isDraft) {
    pdf.setFontSize(60);
    pdf.setTextColor(220);
    pdf.text('DRAF', pageW / 2, pageH / 2, { align: 'center', angle: 30 });
    pdf.setTextColor(0);
  }

  pdf.save(`SIMAHAD_${fileBaseName.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
}
