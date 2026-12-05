import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { formatDateTimeWita, formatDateWita } from '../lib/domainLogic';
import { PERMISSION_STATUS_LABELS } from '../lib/letterAdministration';

interface VerifyResult {
  valid: true;
  kind: 'SURAT_IZIN' | 'SURAT_RESMI';
  number: string;
  type: string;
  subjectName: string;
  subjectId: string;
  validFrom?: string;
  validUntil?: string;
  issuedAt?: string;
  signerName: string;
  signerTitle: string;
  status: string;
  institution: string;
}

/** Halaman publik hasil pemindaian QR Code pada surat elektronik SIMA'HAD. */
export default function LetterVerificationPage() {
  const { code = '' } = useParams();
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/public/verify-letter/${encodeURIComponent(code)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok) setResult(data as VerifyResult);
        else setError((data as { error?: string }).error ?? 'Surat tidak ditemukan.');
      })
      .catch(() => !cancelled && setError('Tidak dapat menghubungi server. Coba lagi.'));
    return () => {
      cancelled = true;
    };
  }, [code]);

  const rows: Array<[string, string]> = result
    ? [
        ['Nomor surat', result.number],
        ['Jenis surat', result.type],
        ['Atas nama', result.subjectId ? `${result.subjectName} (${result.subjectId})` : result.subjectName],
        ...(result.validFrom && result.validUntil
          ? ([['Masa izin', `${formatDateTimeWita(result.validFrom)} s.d. ${formatDateTimeWita(result.validUntil)}`]] as Array<[string, string]>)
          : []),
        ['Tanggal terbit', result.issuedAt ? formatDateWita(result.issuedAt) : '-'],
        ['Ditandatangani', `${result.signerName}${result.signerTitle ? ` — ${result.signerTitle}` : ''}`],
        ...(result.kind === 'SURAT_IZIN' ? ([['Status izin', PERMISSION_STATUS_LABELS[result.status] ?? result.status]] as Array<[string, string]>) : []),
      ]
    : [];

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <p className="text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">Verifikasi Dokumen SIMA’HAD</p>
        {!result && !error && <p className="text-sm text-[#64748B]">Memeriksa keaslian surat…</p>}
        {error && (
          <div className="flex gap-3">
            <ShieldAlert className="w-6 h-6 text-[#DC2626] shrink-0" />
            <div>
              <p className="font-bold text-[#DC2626]">Surat tidak terverifikasi</p>
              <p className="text-xs text-[#64748B] mt-1">{error}</p>
            </div>
          </div>
        )}
        {result && (
          <>
            <div className="flex gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#16A34A] shrink-0" />
              <div>
                <p className="font-bold text-[#16A34A]">Surat asli dan tercatat</p>
                <p className="text-xs text-[#64748B] mt-1">Diterbitkan melalui sistem resmi {result.institution}.</p>
              </div>
            </div>
            <dl className="divide-y divide-slate-100 text-xs">
              {rows.map(([label, value]) => (
                <div key={label} className="py-2 grid grid-cols-[110px_1fr] gap-2">
                  <dt className="text-[#64748B]">{label}</dt>
                  <dd className={`font-medium text-[#1E293B] ${label === 'Nomor surat' ? 'break-all' : 'break-words'}`}>{value}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        <Link to="/" className="inline-block text-xs font-semibold text-[#005F99] hover:underline">
          Ke beranda SIMA’HAD
        </Link>
      </div>
    </div>
  );
}
