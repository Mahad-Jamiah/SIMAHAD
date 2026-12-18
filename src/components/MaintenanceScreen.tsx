import React, { useState } from 'react';
import { LogOut, RefreshCw, Wrench } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { DEFAULT_MAINTENANCE_MESSAGE } from '../lib/maintenanceMode';
import type { PublicMaintenanceInfo } from '../types/simahad';

function formatStartedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('id-ID', {
    timeZone: 'Asia/Makassar',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Halaman yang tampil bagi pengguna (selain Super Admin) selama Mode Pemeliharaan aktif. */
export default function MaintenanceScreen({ info }: { info: PublicMaintenanceInfo }) {
  const { publicOverview, recheckMaintenance, logout, pushToast } = useSimahad();
  const [checking, setChecking] = useState(false);
  const logo = publicOverview?.institution?.logoDataUrl || '/assets/brand/logo-mahad.webp';
  const startedLabel = formatStartedAt(info.startedAt);

  async function handleRecheck() {
    setChecking(true);
    const ready = await recheckMaintenance();
    setChecking(false);
    if (ready) {
      pushToast('success', 'Pemeliharaan telah selesai. Selamat datang kembali di SIMA’HAD.');
    } else {
      pushToast('info', 'Sistem masih dalam pemeliharaan. Silakan coba lagi beberapa saat lagi.');
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 text-center">
        <img src={logo} alt="Logo UPT. Ma’had Al-Jami’ah" className="w-20 h-20 object-contain mx-auto" />
        <div className="mt-5 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
          <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
          Mode Pemeliharaan
        </div>
        <h1 className="mt-3 text-xl font-bold text-[#093F69]">SIMA’HAD sedang diperbarui</h1>
        <p className="mt-3 text-sm text-slate-700 leading-relaxed">{info.message || DEFAULT_MAINTENANCE_MESSAGE}</p>
        <p className="mt-3 text-xs text-slate-500 leading-relaxed">
          Untuk menjaga keamanan data, pengisian dan penyimpanan data ditutup sementara. Halaman ini akan kembali
          otomatis setelah pemeliharaan selesai.
          {startedLabel ? ` Dimulai ${startedLabel} WITA.` : ''}
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-center">
          <button
            type="button"
            onClick={() => void handleRecheck()}
            disabled={checking}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#005F99] text-white text-sm font-semibold hover:bg-[#004d7d] disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
            {checking ? 'Memeriksa...' : 'Periksa Lagi'}
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );
}
