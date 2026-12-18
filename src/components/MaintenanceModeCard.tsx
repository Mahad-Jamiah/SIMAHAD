import React, { useState } from 'react';
import { CheckCircle2, Power, Wrench } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { ConfirmDialog } from './UiPrimitives';
import { DEFAULT_MAINTENANCE_MESSAGE, MAINTENANCE_MESSAGE_MAX_LENGTH } from '../lib/maintenanceMode';

function formatWita(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toLocaleString('id-ID', {
    timeZone: 'Asia/Makassar',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })} WITA`;
}

/** Kartu Mode Pemeliharaan — hanya dirender untuk Super Admin. */
export default function MaintenanceModeCard() {
  const { user, dataset, apiFetch, refreshState, refreshPublicOverview, pushToast } = useSimahad();
  const state = dataset?.maintenance ?? null;
  const active = Boolean(state?.active);
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState<'ON' | 'OFF' | null>(null);
  const [busy, setBusy] = useState(false);

  if (user?.role !== 'SUPER_ADMIN') return null;

  async function apply(nextActive: boolean) {
    setConfirm(null);
    setBusy(true);
    try {
      await apiFetch('/api/admin/maintenance', {
        method: 'PUT',
        body: JSON.stringify({ active: nextActive, message: nextActive ? message : '' }),
      });
      await refreshState();
      void refreshPublicOverview();
      if (nextActive) setMessage('');
      pushToast(
        nextActive ? 'info' : 'success',
        nextActive
          ? 'Mode Pemeliharaan AKTIF: hanya Super Admin yang dapat masuk dan menyimpan data.'
          : 'Mode Pemeliharaan dinonaktifkan: seluruh pengguna dapat kembali masuk.'
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengubah Mode Pemeliharaan.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={`bg-white border rounded-xl p-6 space-y-4 ${active ? 'border-amber-300 ring-1 ring-amber-200' : 'border-slate-200'}`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
            active ? 'bg-amber-50 text-[#D97706]' : 'bg-slate-100 text-slate-600'
          }`}
        >
          <Wrench className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-[#093F69]">
            Mode Pemeliharaan —{' '}
            <span className={active ? 'text-[#D97706]' : 'text-[#1A9343]'}>{active ? 'AKTIF' : 'NONAKTIF'}</span>
          </h2>
          <p className="text-[#64748B] leading-relaxed">
            Aktifkan sebelum melakukan redeploy/pembaruan fitur. Selama aktif, <strong>hanya Super Admin</strong> yang
            dapat masuk dan menyimpan data. Mahasantri dan pengguna lain (termasuk Admin Operator) melihat halaman
            pemberitahuan, sedangkan login, pendaftaran akun, dan lupa sandi ditutup sementara. Status ini tetap berlaku
            setelah redeploy sampai Anda menonaktifkannya.
          </p>
          <p className="text-[#64748B] leading-relaxed">
            Untuk masuk selama pemeliharaan: <strong>ketuk logo Ma’had 5 kali</strong> pada halaman pemberitahuan. Membuka alamat
            /login langsung atau memuat ulang halaman login akan kembali ke halaman pemberitahuan. Cara ini tidak
            ditampilkan kepada pengguna lain.
          </p>
        </div>
      </div>

      {active ? (
        <div className="space-y-3">
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
            <p>
              <strong>Pesan untuk pengguna:</strong> {state?.message}
            </p>
            <p className="text-[11px] text-amber-800">
              Diaktifkan oleh {state?.startedBy} · {formatWita(state?.startedAt)}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirm('OFF')}
            className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-emerald-700 disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Selesai — Nonaktifkan Mode Pemeliharaan
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="font-semibold text-[#1E293B]">Pesan untuk pengguna (opsional)</span>
            <textarea
              value={message}
              maxLength={MAINTENANCE_MESSAGE_MAX_LENGTH}
              onChange={(e) => setMessage(e.target.value)}
              rows={2}
              placeholder={`Contoh: Sistem sedang diperbarui, silakan kembali pukul 22.00 WITA. (Kosongkan untuk pesan bawaan: "${DEFAULT_MAINTENANCE_MESSAGE}")`}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#005F99]/30"
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirm('ON')}
            className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#D97706] rounded-lg hover:bg-amber-700 disabled:opacity-50"
          >
            <Power className="w-3.5 h-3.5" /> Aktifkan Mode Pemeliharaan
          </button>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[#475569] leading-relaxed">
            <strong>Urutan redeploy yang aman:</strong> (1) umumkan jadwal lewat menu Pengumuman; (2) aktifkan Mode
            Pemeliharaan lalu tunggu 1–2 menit; (3) Unduh Backup JSON Lengkap dan klik Simpan ke Cloud Sekarang; (4)
            redeploy; (5) periksa fitur baru; (6) nonaktifkan Mode Pemeliharaan.
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirm === 'ON'}
        title="Aktifkan Mode Pemeliharaan?"
        message="Seluruh pengguna selain Super Admin akan dialihkan ke halaman pemberitahuan dan tidak dapat masuk, mengisi, maupun menyimpan data sampai Mode Pemeliharaan dinonaktifkan."
        confirmLabel="Ya, Aktifkan"
        danger
        onConfirm={() => void apply(true)}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'OFF'}
        title="Nonaktifkan Mode Pemeliharaan?"
        message="Pastikan redeploy sudah selesai dan fitur baru sudah diperiksa. Setelah dinonaktifkan, seluruh pengguna dapat kembali masuk dan menyimpan data."
        confirmLabel="Ya, Nonaktifkan"
        onConfirm={() => void apply(false)}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
