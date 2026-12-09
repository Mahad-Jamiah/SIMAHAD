import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { InstitutionSettings } from '../types/simahad';
import { formatDateWita } from '../lib/domainLogic';
import type { FinalExamTranscriptDocModel } from '../lib/finalExamTranscriptDocument';
import { verificationUrl } from '../lib/letterDocument';
import { InstitutionLogo } from './UiPrimitives';

function fmtScore(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
}

/**
 * Pratinjau layar dokumen resmi Kartu Hasil Evaluasi Akhir Pembinaan Mahasantri
 * (tata letak serasi dengan berkas PDF resmi A4 yang diunduh).
 */
export function FinalExamTranscriptView({
  doc,
  inst,
}: {
  doc: FinalExamTranscriptDocModel;
  inst: InstitutionSettings;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (doc.isOfficial && doc.signatureMode === 'QR' && doc.verificationCode) {
      void QRCode.toDataURL(verificationUrl(doc.verificationCode), { margin: 0, width: 240 }).then((url) => {
        if (!cancelled) setQrDataUrl(url);
      });
    } else {
      setQrDataUrl(null);
    }
    return () => {
      cancelled = true;
    };
  }, [doc.isOfficial, doc.signatureMode, doc.verificationCode]);

  return (
    <div className="relative border border-slate-300 rounded-lg p-6 sm:p-8 bg-white text-[#1E293B] space-y-5 text-xs leading-relaxed font-serif overflow-hidden">
      {!doc.isOfficial && (
        <span
          aria-hidden
          className="pointer-events-none select-none absolute inset-0 flex items-center justify-center text-4xl sm:text-5xl font-bold text-slate-200/80 -rotate-[25deg]"
        >
          BELUM DISAHKAN
        </span>
      )}

      {/* Kop Resmi Ma'had */}
      <div className="relative flex items-center gap-4 pb-3 border-b-[3px] border-double border-[#093F69]">
        <InstitutionLogo logoDataUrl={inst.logoDataUrl} size="md" />
        <div className="flex-1 text-center">
          <p className="font-bold text-[11px] tracking-wide">KEMENTERIAN AGAMA REPUBLIK INDONESIA</p>
          <p className="font-bold text-sm text-[#093F69]">{inst.parentInstitution.toUpperCase()}</p>
          <p className="font-bold text-xs">{inst.unitName.toUpperCase()}</p>
          <p className="text-[10px] text-[#64748B]">{inst.address}</p>
          <p className="text-[10px] text-[#64748B]">
            Telp. {inst.phone} · {inst.email} · {inst.website}
          </p>
        </div>
      </div>

      {/* Judul Dokumen */}
      <div className="relative text-center space-y-1">
        <h3 className="text-sm font-bold uppercase underline text-[#093F69] tracking-wide">
          Kartu Hasil Evaluasi Akhir Pembinaan Mahasantri
        </h3>
        <p className="font-mono text-[11px] text-slate-700">
          Nomor: {doc.documentNumber} · Tahun Pembinaan {doc.coachingYear}
        </p>
      </div>

      {/* Identitas Mahasantri */}
      <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs">
        <table className="w-full">
          <tbody>
            <tr>
              <td className="py-0.5 text-slate-600 whitespace-nowrap pr-2">Nama Lengkap</td>
              <td className="py-0.5 pr-1">:</td>
              <td className="py-0.5 font-bold text-slate-900">{doc.studentName}</td>
            </tr>
            <tr>
              <td className="py-0.5 text-slate-600 whitespace-nowrap pr-2">NIM</td>
              <td className="py-0.5 pr-1">:</td>
              <td className="py-0.5 font-mono font-bold text-slate-900">{doc.nim}</td>
            </tr>
            <tr>
              <td className="py-0.5 text-slate-600 whitespace-nowrap pr-2">Jenis Kelamin</td>
              <td className="py-0.5 pr-1">:</td>
              <td className="py-0.5 font-semibold text-slate-900">{doc.genderLabel}</td>
            </tr>
            <tr>
              <td className="py-0.5 text-slate-600 whitespace-nowrap pr-2">Tempat, Tgl Lahir</td>
              <td className="py-0.5 pr-1">:</td>
              <td className="py-0.5 font-semibold text-slate-900">{doc.birthPlaceDate}</td>
            </tr>
          </tbody>
        </table>
        <table className="w-full">
          <tbody>
            <tr>
              <td className="py-0.5 text-slate-600 whitespace-nowrap pr-2">Fakultas</td>
              <td className="py-0.5 pr-1">:</td>
              <td className="py-0.5 font-semibold text-slate-900">{doc.facultyName}</td>
            </tr>
            <tr>
              <td className="py-0.5 text-slate-600 whitespace-nowrap pr-2">Program Studi</td>
              <td className="py-0.5 pr-1">:</td>
              <td className="py-0.5 font-semibold text-slate-900">{doc.studyProgramName}</td>
            </tr>
            <tr>
              <td className="py-0.5 text-slate-600 whitespace-nowrap pr-2">Asrama Pembinaan</td>
              <td className="py-0.5 pr-1">:</td>
              <td className="py-0.5 font-semibold text-slate-900">{doc.dormitoryName}</td>
            </tr>
            <tr>
              <td className="py-0.5 text-slate-600 whitespace-nowrap pr-2">Angkatan</td>
              <td className="py-0.5 pr-1">:</td>
              <td className="py-0.5 font-semibold text-slate-900">{doc.cohort}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Tabel Nilai Resmi */}
      <div className="relative overflow-x-auto">
        <table className="w-full border-collapse border border-slate-300 text-xs">
          <thead>
            <tr className="bg-[#093F69] text-white">
              <th className="border border-[#093F69] px-2.5 py-2 text-center w-10">No.</th>
              <th className="border border-[#093F69] px-3 py-2 text-left">Komponen Evaluasi Akhir</th>
              <th className="border border-[#093F69] px-2.5 py-2 text-center w-28">Batas Kelulusan</th>
              <th className="border border-[#093F69] px-2.5 py-2 text-center w-24">Nilai Perolehan</th>
              <th className="border border-[#093F69] px-2.5 py-2 text-center w-32">Status Kelulusan</th>
            </tr>
          </thead>
          <tbody>
            {doc.rows.map((r) => (
              <tr key={r.no} className="even:bg-slate-50/70">
                <td className="border border-slate-300 px-2.5 py-1.5 text-center tabular-nums">{r.no}</td>
                <td className="border border-slate-300 px-3 py-1.5 font-medium text-slate-900">{r.subjectName}</td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-center text-slate-600 tabular-nums">
                  ≥ {fmtScore(r.passingScore)}
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-center font-bold text-[#093F69] tabular-nums">
                  {fmtScore(r.score)}
                </td>
                <td
                  className={`border border-slate-300 px-2.5 py-1.5 text-center font-semibold ${
                    r.statusLabel === 'Lulus'
                      ? 'text-[#007B4B]'
                      : r.statusLabel === 'Tidak Lulus'
                        ? 'text-[#E12632]'
                        : 'text-slate-500'
                  }`}
                >
                  {r.statusLabel}
                </td>
              </tr>
            ))}
            <tr className="bg-slate-100 font-bold text-[#093F69]">
              <td colSpan={3} className="border border-slate-300 px-3 py-2 text-right">
                Nilai Rata-Rata Evaluasi Akhir &amp; Predikat Kelulusan
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-center tabular-nums">
                {fmtScore(doc.averageScore)}
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-center">{doc.predicate || 'Belum Dinilai'}</td>
            </tr>
          </tbody>
        </table>
        <div className="border-x border-b border-slate-300 px-3 py-2 text-[11px] bg-white flex flex-wrap gap-2">
          <span className="font-bold text-slate-700">Keputusan Kelulusan Keseluruhan:</span>
          <span className={`font-bold ${doc.passedAll ? 'text-[#007B4B]' : 'text-[#E12632]'}`}>
            {doc.averageScore === null
              ? 'BELUM DINILAI'
              : doc.passedAll
                ? `LULUS (${doc.passedCount} dari ${doc.totalSubjects} komponen evaluasi memenuhi batas kelulusan)`
                : `BELUM MEMENUHI SYARAT KELULUSAN (${doc.passedCount} dari ${doc.totalSubjects} komponen lulus)`}
          </span>
        </div>
      </div>

      <p className="relative text-[10px] italic text-slate-600">
        Keterangan Predikat: Mumtaz (≥ 94,5) · Jayyid Jiddan (89,5–94,4) · Jayyid (79,5–89,4) · Maqbul (69,5–79,4) ·
        Dhaif (29,5–69,4) · Mubtadi&apos; (&lt; 29,5).
      </p>

      {/* Blok Pengesahan Resmi Mudir */}
      <div className="relative pt-2 flex justify-end">
        <div className="w-64 space-y-0.5">
          <p>Kendari, {formatDateWita(doc.signedAtIso)}</p>
          <p>{doc.signer?.title ?? inst.leaderTitle}</p>
          <div className="h-20 flex items-center">
            {doc.isOfficial && doc.signer && doc.signatureMode === 'TTD' && doc.signer.signatureDataUrl ? (
              <img
                src={doc.signer.signatureDataUrl}
                alt={`Tanda tangan resmi ${doc.signer.name}`}
                className="max-h-20 max-w-[180px] object-contain"
              />
            ) : qrDataUrl ? (
              <img src={qrDataUrl} alt="QR Code verifikasi keaslian dokumen" className="w-[72px] h-[72px]" />
            ) : (
              <span className="text-[10px] italic text-slate-400">(Menunggu pengesahan Mudir Ma’had)</span>
            )}
          </div>
          <p className="font-bold underline">{doc.signer?.name ?? '( ........................................ )'}</p>
          {doc.signer?.nip && <p className="font-mono text-[11px]">NIP. {doc.signer.nip}</p>}
        </div>
      </div>

      {doc.verificationCode && (
        <p className="relative pt-3 border-t border-slate-200 text-[10px] text-[#64748B] text-center font-sans">
          Dokumen resmi elektronik SIMA’HAD · Kode verifikasi{' '}
          <span className="font-mono font-semibold">{doc.verificationCode}</span>
          {doc.signatureMode === 'QR' && ' · Pindai QR Code untuk memeriksa keaslian'}
        </p>
      )}
    </div>
  );
}
