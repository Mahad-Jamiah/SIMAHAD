import React from 'react';
import { Link } from 'react-router-dom';
import type { SignatureMode, UserAccount } from '../types/simahad';

/** Pilihan bentuk tanda tangan saat menerbitkan surat: QR Code verifikasi atau TTD asli yang diunggah. */
export function SignatureModePicker({ user, value, onChange }: { user: UserAccount; value: SignatureMode; onChange: (mode: SignatureMode) => void }) {
  const hasSignature = Boolean(user.signatureDataUrl);
  const options: Array<{ mode: SignatureMode; title: string; description: string; disabled: boolean }> = [
    { mode: 'QR', title: 'QR Code verifikasi', description: 'QR Code yang dapat dipindai untuk memeriksa keaslian surat.', disabled: false },
    {
      mode: 'TTD',
      title: 'Tanda tangan asli',
      description: hasSignature ? 'Gambar tanda tangan yang Anda unggah di Profil.' : 'Belum ada tanda tangan. Unggah di menu Profil.',
      disabled: !hasSignature,
    },
  ];
  return (
    <fieldset className="space-y-2">
      <legend className="font-medium text-[#1E293B] mb-1">Bentuk tanda tangan</legend>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {options.map((o) => (
          <label
            key={o.mode}
            className={`flex gap-2 p-3 border rounded-lg ${o.disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'} ${
              value === o.mode ? 'border-[#005F99] bg-sky-50' : 'border-slate-200'
            }`}
          >
            <input type="radio" name="signatureMode" disabled={o.disabled} checked={value === o.mode} onChange={() => onChange(o.mode)} className="mt-0.5" />
            <span>
              <span className="block font-semibold text-[#1E293B]">{o.title}</span>
              <span className="block text-[11px] text-[#64748B]">{o.description}</span>
              {o.mode === 'TTD' && hasSignature && user.signatureDataUrl && (
                <img src={user.signatureDataUrl} alt="Tanda tangan Anda" className="mt-1 max-h-10 object-contain" />
              )}
            </span>
          </label>
        ))}
      </div>
      {!hasSignature && (
        <Link to="/app/profil" className="inline-block text-[11px] font-semibold text-[#005F99] hover:underline">
          Unggah tanda tangan di Profil →
        </Link>
      )}
    </fieldset>
  );
}
