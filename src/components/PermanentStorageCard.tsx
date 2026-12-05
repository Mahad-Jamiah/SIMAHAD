import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CloudCheck, CloudUpload, RefreshCw } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { formatDateTimeWita } from '../lib/domainLogic';

interface StorageStatus {
  mode: 'CLOUD' | 'LOCAL_ONLY' | 'UNAVAILABLE';
  credentialSource: 'EMULATOR' | 'SERVICE_ACCOUNT' | 'CLOUD_RUN' | null;
  restoredFromCloud: boolean;
  restoredSavedAt: string | null;
  lastSavedAt: string | null;
  lastSavedBytes: number | null;
  pendingSave: boolean;
  lastError: string | null;
  lastErrorAt: string | null;
  reason: string | null;
  conflictDetectedAt: string | null;
  quotaPausedUntil: string | null;
  usage: { since: string; readUnits: number; writeUnits: number; resetsAt: string };
}

interface NightlyBackupStatus {
  configured: boolean;
  hourWita: number;
  keep: number;
  targets: { copyDir: string | null; drive: 'OAUTH' | 'SERVICE_ACCOUNT' | null };
  configProblems: string[];
  running: boolean;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastFileName: string | null;
  lastBytes: number | null;
  lastResults: Array<{ target: 'COPY_DIR' | 'GOOGLE_DRIVE'; ok: boolean; message: string }>;
  nextRunAt: string | null;
}

const SOURCE_LABELS: Record<NonNullable<StorageStatus['credentialSource']>, string> = {
  CLOUD_RUN: 'akun layanan Cloud Run (otomatis)',
  SERVICE_ACCOUNT: 'kunci akun layanan (Secret)',
  EMULATOR: 'emulator pengujian',
};

function formatSize(bytes: number | null): string {
  if (!bytes) return '-';
  return bytes > 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.round(bytes / 1000)} KB`;
}

/** Status penyimpanan permanen: apakah data aman saat deploy ulang. Khusus Super Admin. */
export function PermanentStorageCard() {
  const { apiFetch, pushToast } = useSimahad();
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [nightly, setNightly] = useState<NightlyBackupStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ storage: StorageStatus; nightlyBackup?: NightlyBackupStatus }>('/api/admin/storage-status');
      setStatus(res.storage);
      setNightly(res.nightlyBackup ?? null);
    } catch {
      setStatus(null);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  async function retryRead() {
    setBusy(true);
    try {
      const res = await apiFetch<{ storage: StorageStatus }>('/api/admin/storage-status/retry', { method: 'POST' });
      setStatus(res.storage);
      pushToast('success', 'Data cloud berhasil dibaca. Silakan muat ulang halaman.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Data cloud belum bisa dibaca.');
      void load();
    } finally {
      setBusy(false);
    }
  }

  async function saveNow() {
    setBusy(true);
    try {
      const res = await apiFetch<{ storage: StorageStatus }>('/api/admin/storage-status/save', { method: 'POST' });
      setStatus(res.storage);
      pushToast('success', 'Seluruh data tersimpan ke cloud.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan ke cloud.');
      void load();
    } finally {
      setBusy(false);
    }
  }

  async function runNightly() {
    setBusy(true);
    try {
      const res = await apiFetch<{ nightlyBackup: NightlyBackupStatus }>('/api/admin/nightly-backup/run', { method: 'POST' });
      setNightly(res.nightlyBackup);
      pushToast('success', 'Cadangan otomatis berhasil dibuat.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Cadangan otomatis gagal.');
    } finally {
      setBusy(false);
      void load();
    }
  }

  if (!status) return null;
  const safe = status.mode === 'CLOUD';
  const unavailable = status.mode === 'UNAVAILABLE';

  return (
    <div className={`border rounded-xl p-6 space-y-3 ${safe ? 'bg-white border-slate-200' : 'bg-amber-50 border-amber-300'}`}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              safe ? 'bg-emerald-50 text-[#1A9343]' : 'bg-amber-100 text-[#B45309]'
            }`}
          >
            {safe ? <CloudCheck className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-[#093F69]">
              Penyimpanan Permanen —{' '}
              <span className={safe ? 'text-[#1A9343]' : 'text-[#B45309]'}>
                {safe ? 'AKTIF (Cloud Firestore)' : unavailable ? 'DATA CLOUD BELUM TERBACA' : 'BELUM AKTIF'}
              </span>
            </h2>
            {safe ? (
              <p className="text-[#64748B] leading-relaxed">
                Seluruh data (akun, kata sandi, mahasantri, foto profil, logo, foto gedung, dan semua fitur) otomatis disalin
                ke Cloud Firestore setiap ada perubahan, lalu dibaca kembali saat server menyala. Data tetap utuh setelah
                deploy ulang atau pengembangan fitur.
              </p>
            ) : unavailable ? (
              <p className="text-[#92400E] leading-relaxed">
                {status.reason} Selama itu pengguna melihat pemberitahuan dan perubahan data ditolak, supaya data di cloud tidak
                tertimpa data kosong.
              </p>
            ) : (
              <p className="text-[#92400E] leading-relaxed">
                Data hanya tersimpan di server ini dan <strong>akan hilang saat deploy ulang</strong>. Sebelum deploy, unduh
                Backup JSON Lengkap di bawah, lalu pulihkan setelah deploy. {status.reason}
              </p>
            )}
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Muat ulang status penyimpanan"
            className="inline-flex items-center px-2.5 py-2 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          {unavailable && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void retryRead()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#B45309] rounded-lg hover:bg-[#92400E] disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" /> {busy ? 'Membaca…' : 'Coba Baca Ulang'}
            </button>
          )}
          {safe && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveNow()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-60 whitespace-nowrap"
            >
              <CloudUpload className="w-3.5 h-3.5" /> {busy ? 'Menyimpan…' : 'Simpan ke Cloud Sekarang'}
            </button>
          )}
        </div>
      </div>
      <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-[#475569]">
        <div>
          <dt className="inline font-medium">Tersimpan terakhir: </dt>
          <dd className="inline">
            {status.lastSavedAt ? formatDateTimeWita(status.lastSavedAt) : '-'}
            {status.pendingSave ? ' · ada perubahan menunggu disimpan' : ''}
          </dd>
        </div>
        <div>
          <dt className="inline font-medium">Ukuran data: </dt>
          <dd className="inline">{formatSize(status.lastSavedBytes)}</dd>
        </div>
        <div>
          <dt className="inline font-medium">Saat server menyala: </dt>
          <dd className="inline">
            {status.restoredFromCloud && status.restoredSavedAt
              ? `dipulihkan dari cloud (${formatDateTimeWita(status.restoredSavedAt)})`
              : safe
                ? 'memakai data di server (salinan cloud diperbarui otomatis)'
                : 'tidak terhubung ke cloud'}
          </dd>
        </div>
        <div>
          <dt className="inline font-medium">Kuota dipakai penyimpanan sejak {formatDateTimeWita(status.usage.since)}: </dt>
          <dd className="inline">
            tulis {status.usage.writeUnits.toLocaleString('id-ID')} / 40.000 · baca {status.usage.readUnits.toLocaleString('id-ID')} / 50.000
          </dd>
        </div>
        <div>
          <dt className="inline font-medium">Kredensial: </dt>
          <dd className="inline">{status.credentialSource ? SOURCE_LABELS[status.credentialSource] : 'tidak ada'}</dd>
        </div>
      </dl>
      {status.quotaPausedUntil && (
        <p className="text-[#B45309]">
          Kuota harian Firestore habis. Perubahan tetap tersimpan di server dan akan dikirim ke cloud otomatis setelah kuota
          pulih ({formatDateTimeWita(status.quotaPausedUntil)}). Hindari deploy ulang sampai waktu itu agar perubahan hari ini
          tidak hilang.
        </p>
      )}
      {status.conflictDetectedAt && (
        <p className="text-[#B45309]">
          Terdeteksi lebih dari satu server aktif ({formatDateTimeWita(status.conflictDetectedAt)}). Perubahan dari server lain bisa
          tertimpa. Atur layanan Cloud Run agar maksimal 1 instance.
        </p>
      )}
      {status.lastError && (
        <p className="text-[#B91C1C]">
          Kesalahan terakhir{status.lastErrorAt ? ` (${formatDateTimeWita(status.lastErrorAt)})` : ''}: {status.lastError}
        </p>
      )}
      {nightly && (
        <div className="border-t border-slate-200 pt-3 space-y-1.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-bold text-[#093F69]">
              Cadangan Otomatis Setiap Malam —{' '}
              <span className={nightly.configured ? 'text-[#1A9343]' : 'text-[#64748B]'}>
                {nightly.configured ? `AKTIF (pukul ${String(nightly.hourWita).padStart(2, '0')}.00 WITA)` : 'BELUM DIATUR'}
              </span>
            </h3>
            {nightly.configured && (
              <button
                type="button"
                disabled={busy || nightly.running}
                onClick={() => void runNightly()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold border border-[#005F99]/40 text-[#005F99] rounded-lg hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                <CloudUpload className="w-3.5 h-3.5" /> {nightly.running ? 'Mencadangkan…' : 'Cadangkan Sekarang'}
              </button>
            )}
          </div>
          {nightly.configured ? (
            <>
              <p className="text-[#64748B]">
                Server menyimpan salinan lengkap (data + kata sandi ter-hash) ke{' '}
                {[
                  nightly.targets.copyDir ? `folder cadangan ${nightly.targets.copyDir}` : null,
                  nightly.targets.drive ? 'Google Drive Ma’had' : null,
                ]
                  .filter(Boolean)
                  .join(' dan ')}{' '}
                tanpa perlu ada yang login. {nightly.keep} cadangan terbaru disimpan.
              </p>
              <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-[#475569]">
                <div>
                  <dt className="inline font-medium">Berhasil terakhir: </dt>
                  <dd className="inline">{nightly.lastSuccessAt ? formatDateTimeWita(nightly.lastSuccessAt) : 'belum pernah'}</dd>
                </div>
                <div>
                  <dt className="inline font-medium">Berikutnya: </dt>
                  <dd className="inline">{nightly.nextRunAt ? formatDateTimeWita(nightly.nextRunAt) : '-'}</dd>
                </div>
                {nightly.lastFileName && (
                  <div className="sm:col-span-2">
                    <dt className="inline font-medium">Berkas terakhir: </dt>
                    <dd className="inline break-all">
                      {nightly.lastFileName} ({formatSize(nightly.lastBytes)})
                    </dd>
                  </div>
                )}
              </dl>
              {nightly.lastResults.map((r) => (
                <p key={r.target} className={r.ok ? 'text-[#1A9343]' : 'text-[#B91C1C]'}>
                  {r.target === 'GOOGLE_DRIVE' ? 'Google Drive' : 'Folder cadangan'}: {r.message}
                </p>
              ))}
            </>
          ) : (
            <p className="text-[#64748B]">
              Belum ada tujuan cadangan otomatis di server ini. Petugas TI dapat mengaturnya (folder cadangan kampus dan/atau
              Google Drive) sesuai Panduan Pemasangan Server Kampus. Sementara itu, gunakan tombol Unduh Backup JSON Lengkap secara
              berkala.
            </p>
          )}
          {nightly.configProblems.map((p) => (
            <p key={p} className="text-[#B45309]">
              Pengaturan belum lengkap: {p}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
