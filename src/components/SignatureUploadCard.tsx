import React, { useState } from 'react';
import { PenLine, Trash2, Upload } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { canSignLetters } from '../lib/letterAdministration';
import type { UserAccount } from '../types/simahad';

const MAX_BYTES = 290_000;

/** Unggah tanda tangan asli untuk Surat Izin & surat resmi (khusus Pimpinan dan Pengasuh senior). */
export function SignatureUploadCard() {
  const { user, apiFetch, updateCurrentUser, pushToast } = useSimahad();
  const [saving, setSaving] = useState(false);
  if (!user || !canSignLetters(user)) return null;

  async function save(signatureDataUrl: string | null) {
    setSaving(true);
    try {
      const res = await apiFetch<{ user: UserAccount }>('/api/profile/signature', {
        method: 'PUT',
        body: JSON.stringify({ signatureDataUrl }),
      });
      updateCurrentUser(res.user);
      pushToast('success', signatureDataUrl ? 'Tanda tangan tersimpan.' : 'Tanda tangan dihapus.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan tanda tangan.');
    } finally {
      setSaving(false);
    }
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      pushToast('error', 'Gunakan gambar PNG (disarankan latar transparan) atau JPG.');
      return;
    }
    if (file.size > MAX_BYTES) {
      pushToast('error', 'Ukuran gambar tanda tangan maksimal 280 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') void save(reader.result);
    };
    reader.readAsDataURL(file);
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <PenLine className="w-5 h-5 text-[#0075BA] shrink-0 mt-0.5" />
        <div>
          <h2 className="text-sm font-bold text-[#1E293B]">Tanda Tangan Elektronik</h2>
          <p className="text-[11px] text-[#64748B] leading-relaxed max-w-xl">
            Dipakai saat Anda menyetujui Surat Izin atau menerbitkan surat resmi dengan pilihan “Tanda tangan asli”. Gambar hanya terlihat oleh Anda
            dan tercetak pada surat yang Anda tanda tangani. Gunakan PNG berlatar transparan, maksimal 280 KB.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <div className="w-40 h-16 border border-dashed border-slate-300 rounded-lg bg-slate-50 flex items-center justify-center overflow-hidden">
          {user.signatureDataUrl ? (
            <img src={user.signatureDataUrl} alt="Tanda tangan Anda" className="max-h-14 max-w-[150px] object-contain" />
          ) : (
            <span className="text-[11px] text-[#94A3B8]">Belum ada</span>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            {user.signatureDataUrl ? 'Ganti' : 'Unggah'}
            <input type="file" accept="image/png,image/jpeg" className="hidden" disabled={saving} onChange={handleFile} aria-label="Unggah gambar tanda tangan" />
          </label>
          {user.signatureDataUrl && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void save(null)}
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#DC2626] border border-red-200 rounded-lg hover:bg-red-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Hapus
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
