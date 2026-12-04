import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import jsPDF from 'jspdf';
import { CreditCard, Download, Printer } from 'lucide-react';
import { InstitutionLogo, Modal } from './UiPrimitives';
import { buildStudentCardQrPayload } from '../lib/featureHelpers';
import type { InstitutionSettings, Student } from '../types/simahad';

export interface StudentCardViewData {
  student: Student;
  photoDataUrl?: string | null;
  facultyName: string;
  studyProgramName: string;
  dormitoryName: string;
  floorName: string;
  roomNumber: string;
  institution: InstitutionSettings;
}

export function StudentIdCardModal({
  open,
  data,
  onClose,
  onDownloaded,
}: {
  open: boolean;
  data: StudentCardViewData | null;
  onClose: () => void;
  onDownloaded?: () => void;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const qrPayload = data ? buildStudentCardQrPayload(data.student) : '';

  useEffect(() => {
    let active = true;
    if (!open || !qrPayload) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 1,
      color: { dark: '#093F69', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, qrPayload]);

  function handleDownloadCardPdf() {
    if (!data) return;
    const { student, facultyName, studyProgramName, dormitoryName, floorName, roomNumber, institution } = data;
    // CR-80 landscape card centered on A4 sheet for clean cutting / lamination
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const cardW = 85.6;
    const cardH = 54;
    const x = (210 - cardW) / 2;
    const y = 32;

    pdf.setFont('times', 'bold');
    pdf.setFontSize(11);
    pdf.setTextColor(9, 63, 105);
    pdf.text('KARTU IDENTITAS MAHASANTRI & KARTU QR SIMA’HAD', 105, 18, { align: 'center' });
    pdf.setFont('times', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text('Ukuran Standar ID Card CR-80 (85,6 × 54 mm) — Siap Cetak & Laminasi', 105, 24, { align: 'center' });

    // Card background & border
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(9, 63, 105);
    pdf.setLineWidth(0.4);
    pdf.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'FD');

    // Header band
    pdf.setFillColor(9, 63, 105);
    pdf.rect(x, y, cardW, 13.5, 'F');
    pdf.setFillColor(237, 199, 42);
    pdf.rect(x, y + 13.5, cardW, 1.1, 'F');

    pdf.setTextColor(255, 255, 255);
    pdf.setFont('times', 'bold');
    pdf.setFontSize(7.5);
    pdf.text(institution.unitName.toUpperCase(), x + 4, y + 5.5);
    pdf.setFont('times', 'normal');
    pdf.setFontSize(6.5);
    pdf.text(institution.parentInstitution, x + 4, y + 9.5);
    pdf.setTextColor(237, 199, 42);
    pdf.setFont('times', 'bold');
    pdf.setFontSize(6.5);
    pdf.text('KARTU MAHASANTRI', x + cardW - 4, y + 7.5, { align: 'right' });

    // Photo frame
    const photoX = x + 4;
    const photoY = y + 17.5;
    const photoW = 16;
    const photoH = 20;
    if (data.photoDataUrl && /^data:image\/(png|jpeg|jpg|webp);base64,/.test(data.photoDataUrl)) {
      try {
        const fmt = data.photoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
        pdf.addImage(data.photoDataUrl, fmt, photoX, photoY, photoW, photoH);
      } catch {
        pdf.setFillColor(241, 245, 249);
        pdf.rect(photoX, photoY, photoW, photoH, 'F');
      }
    } else {
      pdf.setFillColor(241, 245, 249);
      pdf.setDrawColor(203, 213, 225);
      pdf.rect(photoX, photoY, photoW, photoH, 'FD');
      pdf.setTextColor(9, 63, 105);
      pdf.setFont('times', 'bold');
      pdf.setFontSize(9);
      const initials = student.fullName
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0] || '')
        .join('')
        .toUpperCase();
      pdf.text(initials || 'MS', photoX + photoW / 2, photoY + 11.5, { align: 'center' });
    }

    // Student details
    const textX = photoX + photoW + 3;
    pdf.setTextColor(9, 63, 105);
    pdf.setFont('times', 'bold');
    pdf.setFontSize(8.5);
    const nameLines = pdf.splitTextToSize(student.fullName, 38);
    pdf.text(nameLines.slice(0, 2), textX, y + 20.5);

    pdf.setTextColor(30, 41, 59);
    pdf.setFont('times', 'normal');
    pdf.setFontSize(7);
    pdf.text(`NIM: ${student.nim}`, textX, y + 28);
    pdf.text(pdf.splitTextToSize(`${facultyName} / ${studyProgramName}`, 39).slice(0, 2), textX, y + 32);
    pdf.text(`${dormitoryName}`, textX, y + 39.5);
    pdf.text(`${floorName} · Kamar ${roomNumber}`, textX, y + 43.2);

    // QR Code on right side
    if (qrDataUrl) {
      pdf.addImage(qrDataUrl, 'PNG', x + cardW - 22.5, y + 18, 19, 19);
    }
    pdf.setTextColor(100, 116, 139);
    pdf.setFontSize(5.5);
    pdf.text('QR Identitas', x + cardW - 13, y + 39.5, { align: 'center' });

    // Footer strip
    pdf.setDrawColor(226, 232, 240);
    pdf.line(x + 4, y + 46.8, x + cardW - 4, y + 46.8);
    pdf.setFontSize(6);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`Tahun Pembinaan ${institution.activeCoachingYear} · ${student.gender === 'PUTRA' ? 'Ma’had Putra' : 'Ma’had Putri'}`, x + 4, y + 50.8);
    pdf.setTextColor(0, 95, 153);
    pdf.setFont('times', 'bold');
    pdf.text(institution.appName || 'SIMA’HAD', x + cardW - 4, y + 50.8, { align: 'right' });

    pdf.save(`Kartu_Mahasantri_${student.nim}_${student.fullName.replace(/\s+/g, '_')}.pdf`);
    onDownloaded?.();
  }

  return (
    <Modal
      open={open && Boolean(data)}
      title="Kartu Identitas Mahasantri & Kartu QR"
      subtitle={data ? `${data.student.fullName} · NIM ${data.student.nim}` : undefined}
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      {data && (
        <div className="space-y-5">
          {/* Official CR-80 Card Preview */}
          <div className="print-a4-sheet mx-auto max-w-[460px] rounded-xl overflow-hidden border border-[#093F69]/30 bg-white shadow-sm">
            {/* Header Band */}
            <div className="bg-gradient-to-r from-[#093F69] via-[#055A92] to-[#0075BA] text-white px-4 py-3 border-b-[3px] border-[#EDC72A] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <InstitutionLogo logoDataUrl={data.institution.logoDataUrl} size="sm" />
                <div className="min-w-0">
                  <p className="font-display text-xs font-bold tracking-wide text-white truncate">
                    {data.institution.unitName.toUpperCase()}
                  </p>
                  <p className="text-[10px] text-sky-100/90 truncate">{data.institution.parentInstitution}</p>
                </div>
              </div>
              <span className="text-[10px] font-bold text-[#EDC72A] tracking-wider uppercase whitespace-nowrap">
                Kartu Mahasantri
              </span>
            </div>

            {/* Body */}
            <div className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                {data.photoDataUrl ? (
                  <img
                    src={data.photoDataUrl}
                    alt={`Pas foto ${data.student.fullName}`}
                    className="w-16 h-20 rounded-lg object-cover border border-slate-200 bg-slate-50 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-20 rounded-lg bg-[#093F69]/10 border border-[#093F69]/20 text-[#093F69] font-display font-bold text-base flex items-center justify-center shrink-0">
                    {data.student.fullName
                      .split(' ')
                      .slice(0, 2)
                      .map((w) => w[0] || '')
                      .join('')
                      .toUpperCase()}
                  </div>
                )}

                <div className="min-w-0 space-y-1 text-xs">
                  <h3 className="text-sm font-bold text-[#093F69] leading-snug">{data.student.fullName}</h3>
                  <p className="font-mono text-[11px] font-semibold text-[#005F99] tabular-nums">
                    NIM {data.student.nim}
                  </p>
                  <p className="text-[11px] text-[#64748B] leading-tight">
                    {data.facultyName} — {data.studyProgramName}
                  </p>
                  <p className="text-[11px] font-medium text-[#1E293B] pt-0.5">
                    {data.dormitoryName} · {data.floorName} · Kamar {data.roomNumber}
                  </p>
                </div>
              </div>

              <div className="text-center shrink-0 space-y-1">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Identitas ${data.student.fullName}`}
                    className="w-20 h-20 rounded-lg border border-slate-200 p-1 bg-white"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-[10px] text-slate-400">
                    Memuat QR
                  </div>
                )}
                <p className="text-[9px] font-mono text-[#64748B]">QR Identitas</p>
              </div>
            </div>

            {/* Footer Strip */}
            <div className="px-4 py-2 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-between text-[10px] text-[#64748B]">
              <span>
                Tahun Pembinaan {data.institution.activeCoachingYear} ·{' '}
                {data.student.gender === 'PUTRA' ? 'Ma’had Putra' : 'Ma’had Putri'}
              </span>
              <span className="font-display font-bold text-[#005F99]">{data.institution.appName}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 no-print">
            <p className="text-[11px] text-[#64748B] flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-[#005F99]" />
              QR kartu hanya memuat identitas resmi mahasantri tanpa data sensitif pribadi.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E293B] border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak
              </button>
              <button
                type="button"
                onClick={handleDownloadCardPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
              >
                <Download className="w-3.5 h-3.5" /> Unduh Kartu PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
