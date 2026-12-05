import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { InstitutionSettings } from '../types/simahad';
import { formatDateWita } from '../lib/domainLogic';
import { verificationUrl, type LetterDocModel } from '../lib/letterDocument';
import { InstitutionLogo } from './UiPrimitives';

function Rows({ rows }: { rows: Array<[string, string]> }) {
  if (!rows.length) return null;
  return (
    <table className="ml-4 text-xs">
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label} className="align-top">
            <td className="pr-2 py-0.5 text-[#475569] whitespace-nowrap">{label}</td>
            <td className="pr-1 py-0.5">:</td>
            <td className="py-0.5 font-medium">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Pratinjau surat di layar; tata letaknya mengikuti berkas PDF. */
export function LetterDocumentView({ doc, inst }: { doc: LetterDocModel; inst: InstitutionSettings }) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (doc.signatureMode === 'QR' && doc.verificationCode) {
      void QRCode.toDataURL(verificationUrl(doc.verificationCode), { margin: 0, width: 240 }).then((url) => {
        if (!cancelled) setQrDataUrl(url);
      });
    } else {
      setQrDataUrl(null);
    }
    return () => {
      cancelled = true;
    };
  }, [doc.signatureMode, doc.verificationCode]);

  const [firstParagraph, ...restParagraphs] = doc.paragraphs;

  return (
    <div className="relative border border-slate-300 rounded-lg p-6 sm:p-8 bg-white text-[#1E293B] space-y-4 text-xs leading-relaxed font-serif overflow-hidden">
      {doc.isDraft && (
        <span
          aria-hidden
          className="pointer-events-none select-none absolute inset-0 flex items-center justify-center text-7xl font-bold text-slate-200/80 -rotate-[30deg]"
        >
          DRAF
        </span>
      )}

      {/* Kop surat */}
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

      {doc.layout === 'DINAS' ? (
        <div className="relative space-y-4">
          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2">
            <table className="text-xs">
              <tbody>
                <tr>
                  <td className="pr-2">Nomor</td>
                  <td className="pr-1">:</td>
                  <td className="font-mono">{doc.number}</td>
                </tr>
                <tr>
                  <td className="pr-2">Lampiran</td>
                  <td className="pr-1">:</td>
                  <td>{doc.attachmentNote}</td>
                </tr>
                <tr className="align-top">
                  <td className="pr-2">Perihal</td>
                  <td className="pr-1">:</td>
                  <td className="font-bold max-w-xs">{doc.subject}</td>
                </tr>
              </tbody>
            </table>
            <p className="sm:text-right whitespace-nowrap">Kendari, {formatDateWita(doc.dateIso)}</p>
          </div>
          {doc.recipient?.to && (
            <div>
              <p>Kepada Yth.</p>
              <p className="font-semibold">{doc.recipient.to}</p>
              {doc.recipient.institution && <p>{doc.recipient.institution}</p>}
              <p>di –</p>
              <p className="pl-4">{doc.recipient.place || 'Tempat'}</p>
            </div>
          )}
          {doc.islamicGreeting && <p className="italic">Assalamu’alaikum Warahmatullahi Wabarakatuh</p>}
          {firstParagraph && <p className="text-justify whitespace-pre-line">{firstParagraph}</p>}
          <Rows rows={doc.rows} />
          {restParagraphs.map((p, i) => (
            <p key={i} className="text-justify whitespace-pre-line">
              {p}
            </p>
          ))}
          {doc.islamicGreeting && <p className="italic">Wassalamu’alaikum Warahmatullahi Wabarakatuh</p>}
        </div>
      ) : (
        <div className="relative space-y-3">
          <div className="text-center space-y-0.5">
            <h3 className="text-sm font-bold uppercase underline">{doc.title}</h3>
            <p className="font-mono text-xs">Nomor: {doc.number}</p>
          </div>
          {doc.signerRows && (
            <>
              <p>Yang bertanda tangan di bawah ini:</p>
              <Rows rows={doc.signerRows} />
            </>
          )}
          {doc.intro && <p>{doc.intro}</p>}
          <Rows rows={doc.rows} />
          {doc.paragraphs.map((p, i) => (
            <p key={i} className="text-justify whitespace-pre-line">
              {p}
            </p>
          ))}
        </div>
      )}

      {/* Tanda tangan */}
      <div className="relative pt-2 flex justify-end">
        <div className="w-64 space-y-0.5">
          {doc.layout !== 'DINAS' && <p>Kendari, {formatDateWita(doc.dateIso)}</p>}
          <p>{doc.signer?.title ?? inst.leaderTitle}</p>
          <div className="h-20 flex items-center">
            {doc.signer && doc.signatureMode === 'TTD' && doc.signer.signatureDataUrl ? (
              <img src={doc.signer.signatureDataUrl} alt={`Tanda tangan ${doc.signer.name}`} className="max-h-20 max-w-[180px] object-contain" />
            ) : qrDataUrl ? (
              <img src={qrDataUrl} alt="QR Code verifikasi keaslian surat" className="w-[72px] h-[72px]" />
            ) : null}
          </div>
          <p className="font-bold underline">{doc.signer?.name ?? '( ........................................ )'}</p>
          {doc.signer?.nip && <p className="font-mono text-[11px]">NIP. {doc.signer.nip}</p>}
        </div>
      </div>

      {doc.verificationCode && (
        <p className="relative pt-3 border-t border-slate-200 text-[10px] text-[#64748B] text-center font-sans">
          Dokumen elektronik SIMA’HAD · Kode verifikasi <span className="font-mono font-semibold">{doc.verificationCode}</span>
          {doc.signatureMode === 'QR' && ' · Pindai QR Code untuk memeriksa keaslian'}
        </p>
      )}
    </div>
  );
}
