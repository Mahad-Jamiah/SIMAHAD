import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Cloud,
  CloudCheck,
  CloudUpload,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  Server,
} from 'lucide-react';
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

interface NightlyTargetResult {
  target: 'COPY_DIR' | 'GOOGLE_DRIVE';
  ok: boolean;
  message: string;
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
  lastResults: NightlyTargetResult[];
  nextRunAt: string | null;
}

interface CampusStorageStatus {
  statusLevel: 'VERIFIED_PERSISTENT' | 'DECLARED_UNVERIFIED' | 'EPHEMERAL_WARNING' | 'WRITE_ERROR';
  infrastructureDeclaration: 'DECLARED_PERSISTENT' | 'EPHEMERAL_ENV' | 'UNDECLARED_LOCAL';
  declarationSource: string;
  writeHealth: 'OK' | 'NOT_WRITTEN_YET' | 'ERROR';
  recreateVerification: 'VERIFIED' | 'UNVERIFIED' | 'NOT_APPLICABLE';
  recreateVerifiedAt: string | null;
  loadedFromDiskOnBoot: boolean;
  dataDir: string;
  storeFilePath: string;
  storeExists: boolean;
  storeBytes: number | null;
  mirrorExists: boolean;
  mirrorBytes: number | null;
  dailySnapshotDir: string;
  dailySnapshotCount: number;
  latestDailySnapshot: string | null;
  lastSavedAt: string | null;
  lastSavedBytes: number | null;
  pendingLocalWrite: boolean;
  lastWriteError: string | null;
  lastWriteErrorAt: string | null;
}

interface ServerNasBackupStatus {
  configured: boolean;
  copyDir: string | null;
  targetType: 'SEPARATE_DISK_OR_NAS' | 'LOCAL_VOLUME' | 'UNCONFIGURED';
  sameDirAsData: boolean;
  archiveCount: number | null;
  keep: number;
  hourWita: number;
  running: boolean;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastFileName: string | null;
  lastBytes: number | null;
  nextRunAt: string | null;
  lastResult: NightlyTargetResult | null;
}

interface GoogleDriveServerBackupStatus {
  configured: boolean;
  authMode: 'OAUTH' | 'SERVICE_ACCOUNT' | null;
  hourWita: number;
  keep: number;
  running: boolean;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastFileName: string | null;
  lastBytes: number | null;
  nextRunAt: string | null;
  lastResult: NightlyTargetResult | null;
  configProblems: string[];
}

interface ManualBackupStatus {
  available: boolean;
  lastExportAt: string | null;
  lastExportBy: string | null;
  lastRestoreAt: string | null;
  lastRestoreBy: string | null;
  currentUsers: number;
  currentStudents: number;
  currentAttendances: number;
}

interface StorageOverviewPayload {
  overallMode:
    | 'CAMPUS_VERIFIED'
    | 'CAMPUS_UNVERIFIED'
    | 'CLOUD_ONLY'
    | 'CLOUD_UNAVAILABLE'
    | 'WRITE_ERROR'
    | 'EPHEMERAL_AT_RISK';
  ephemeralWarning: boolean;
  campusStorage: CampusStorageStatus;
  serverNasBackup: ServerNasBackupStatus;
  googleDriveBackup: GoogleDriveServerBackupStatus;
  manualBackup: ManualBackupStatus;
}

export interface PermanentStorageCardProps {
  onDownloadManualBackup?: () => void;
  manualBackupBusy?: boolean;
}

const SOURCE_LABELS: Record<NonNullable<StorageStatus['credentialSource']>, string> = {
  CLOUD_RUN: 'akun layanan Cloud Run (otomatis)',
  SERVICE_ACCOUNT: 'kunci akun layanan (Secret)',
  EMULATOR: 'emulator pengujian',
};

function formatSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || bytes <= 0) return '-';
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(2)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

/** Status penyimpanan permanen & pencadangan SIMA'HAD. Khusus Super Admin. */
export function PermanentStorageCard({ onDownloadManualBackup, manualBackupBusy }: PermanentStorageCardProps = {}) {
  const { apiFetch, pushToast } = useSimahad();
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [nightly, setNightly] = useState<NightlyBackupStatus | null>(null);
  const [overview, setOverview] = useState<StorageOverviewPayload | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{
        storage: StorageStatus;
        nightlyBackup?: NightlyBackupStatus;
        overview?: StorageOverviewPayload;
      }>('/api/admin/storage-status');
      setStatus(res.storage);
      setNightly(res.nightlyBackup ?? null);
      setOverview(res.overview ?? null);
    } catch {
      setStatus(null);
      setOverview(null);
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
      await load();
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
      pushToast('success', 'Seluruh data tersimpan ke Cloud Firestore.');
      await load();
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
      pushToast('success', 'Cadangan otomatis server berhasil dibuat.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Cadangan otomatis gagal.');
    } finally {
      setBusy(false);
      void load();
    }
  }

  if (!status) return null;

  const cloudActive = status.mode === 'CLOUD';
  const cloudUnavailable = status.mode === 'UNAVAILABLE';
  const overallMode = overview?.overallMode ?? (cloudActive ? 'CLOUD_ONLY' : cloudUnavailable ? 'CLOUD_UNAVAILABLE' : 'EPHEMERAL_AT_RISK');
  const campus = overview?.campusStorage ?? null;
  const serverNas = overview?.serverNasBackup ?? null;
  const driveServer = overview?.googleDriveBackup ?? null;
  const manual = overview?.manualBackup ?? null;

  const isWarningHeader =
    overallMode === 'EPHEMERAL_AT_RISK' || overallMode === 'CLOUD_UNAVAILABLE' || overallMode === 'WRITE_ERROR';
  const isVerifiedHeader = overallMode === 'CAMPUS_VERIFIED' || overallMode === 'CLOUD_ONLY';

  const headerBadgeText =
    overallMode === 'CAMPUS_VERIFIED'
      ? cloudActive
        ? 'TERVERIFIKASI (Server Kampus + Cloud Firestore)'
        : 'TERVERIFIKASI (Server Kampus)'
      : overallMode === 'CAMPUS_UNVERIFIED'
        ? 'SERVER KAMPUS — BELUM DIVERIFIKASI RECREATE'
        : overallMode === 'CLOUD_ONLY'
          ? 'AKTIF (Cloud Firestore)'
          : overallMode === 'CLOUD_UNAVAILABLE'
            ? 'DATA CLOUD BELUM TERBACA'
            : overallMode === 'WRITE_ERROR'
              ? 'GANGGUAN PENULISAN PENYIMPANAN'
              : 'BELUM AKTIF (Lingkungan Ephemeral)';

  const headerBadgeClass =
    overallMode === 'WRITE_ERROR'
      ? 'text-[#B91C1C]'
      : isVerifiedHeader
        ? 'text-[#1A9343]'
        : overallMode === 'CAMPUS_UNVERIFIED'
          ? 'text-[#005F99]'
          : 'text-[#B45309]';

  const headerCardClass =
    overallMode === 'WRITE_ERROR'
      ? 'bg-red-50/70 border-red-300'
      : isWarningHeader
        ? 'bg-amber-50 border-amber-300'
        : 'bg-white border-slate-200';

  const campusBadge = (() => {
    if (!campus) return { label: 'TIDAK TERSEDIA', cls: 'text-[#64748B]' };
    switch (campus.statusLevel) {
      case 'VERIFIED_PERSISTENT':
        return { label: 'TERKONFIGURASI & TERVERIFIKASI', cls: 'text-[#1A9343]' };
      case 'DECLARED_UNVERIFIED':
        return { label: 'TERKONFIGURASI — BELUM DIVERIFIKASI RECREATE', cls: 'text-[#005F99]' };
      case 'WRITE_ERROR':
        return { label: 'GAGAL MENULIS KE DISK', cls: 'text-[#B91C1C]' };
      default:
        return {
          label:
            campus.infrastructureDeclaration === 'EPHEMERAL_ENV'
              ? 'LINGKUNGAN EPHEMERAL (TIDAK PERSISTEN)'
              : 'BELUM DIDEKLARASIKAN PERSISTEN',
          cls: 'text-[#B45309]',
        };
    }
  })();

  const serverNasBadge = (() => {
    if (!serverNas || !serverNas.configured) return { label: 'BELUM DIATUR', cls: 'text-[#64748B]' };
    if (serverNas.lastResult && !serverNas.lastResult.ok) return { label: 'GAGAL TERAKHIR', cls: 'text-[#B91C1C]' };
    if (serverNas.targetType === 'SEPARATE_DISK_OR_NAS' && !serverNas.sameDirAsData) {
      return { label: `TERKONFIGURASI (Disk/NAS Terpisah · ${String(serverNas.hourWita).padStart(2, '0')}.00 WITA)`, cls: 'text-[#1A9343]' };
    }
    return { label: `TERKONFIGURASI (Volume Lokal · ${String(serverNas.hourWita).padStart(2, '0')}.00 WITA)`, cls: 'text-[#005F99]' };
  })();

  const driveServerBadge = (() => {
    if (!driveServer) return { label: 'NONAKTIF (Opsional)', cls: 'text-[#64748B]' };
    if (driveServer.lastResult && !driveServer.lastResult.ok) return { label: 'GAGAL TERAKHIR', cls: 'text-[#B91C1C]' };
    if (driveServer.configured) {
      return {
        label: `AKTIF (${driveServer.authMode === 'OAUTH' ? 'OAuth Google' : 'Akun Layanan'})`,
        cls: 'text-[#1A9343]',
      };
    }
    if (driveServer.configProblems.length > 0) return { label: 'KONFIGURASI BELUM LENGKAP', cls: 'text-[#B45309]' };
    return { label: 'NONAKTIF (Opsional)', cls: 'text-[#64748B]' };
  })();

  return (
    <div className={`border rounded-xl p-6 space-y-4 ${headerCardClass}`}>
      {/* Ringkasan Status Utama */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              overallMode === 'WRITE_ERROR'
                ? 'bg-red-100 text-[#B91C1C]'
                : isVerifiedHeader
                  ? 'bg-emerald-50 text-[#1A9343]'
                  : overallMode === 'CAMPUS_UNVERIFIED'
                    ? 'bg-sky-50 text-[#005F99]'
                    : 'bg-amber-100 text-[#B45309]'
            }`}
          >
            {overallMode === 'CAMPUS_VERIFIED' ? (
              <Server className="w-5 h-5" />
            ) : overallMode === 'CLOUD_ONLY' ? (
              <CloudCheck className="w-5 h-5" />
            ) : overallMode === 'CAMPUS_UNVERIFIED' ? (
              <Database className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-[#093F69]">
              Status Penyimpanan Permanen &amp; Pencadangan —{' '}
              <span className={headerBadgeClass}>{headerBadgeText}</span>
            </h2>
            {overallMode === 'CAMPUS_VERIFIED' && (
              <p className="text-[#475569] leading-relaxed">
                SIMA’HAD berjalan dalam mode resmi <strong>Penyimpanan Persisten Server Kampus</strong> yang telah
                dinyatakan persisten, berhasil menulis data, serta terverifikasi pasca-recreate container. Cloud
                Firestore bersifat opsional sebagai lapisan tambahan.
              </p>
            )}
            {overallMode === 'CAMPUS_UNVERIFIED' && (
              <p className="text-[#475569] leading-relaxed">
                Administrator infrastruktur telah mengonfigurasi mode <strong>Server Kampus (Volume/Disk)</strong>,
                namun <strong>uji persistensi setelah recreate container belum tercatat</strong>. Lakukan uji{' '}
                <code className="font-mono text-[11px] bg-slate-100 px-1 py-0.5 rounded">docker compose down</code> &amp;{' '}
                <code className="font-mono text-[11px] bg-slate-100 px-1 py-0.5 rounded">up -d</code>, lalu catat waktu
                verifikasi pada <code className="font-mono text-[11px] bg-slate-100 px-1 py-0.5 rounded">SIMAHAD_PERSISTENCE_VERIFIED_AT</code>.
              </p>
            )}
            {overallMode === 'CLOUD_ONLY' && (
              <p className="text-[#64748B] leading-relaxed">
                Aplikasi berjalan di lingkungan container non-persisten dengan <strong>Cloud Firestore aktif</strong>.
                Seluruh data disalin otomatis ke Cloud Firestore dan dipulihkan saat server menyala kembali.
              </p>
            )}
            {overallMode === 'CLOUD_UNAVAILABLE' && (
              <p className="text-[#92400E] leading-relaxed">
                {status.reason} Selama itu pengguna melihat pemberitahuan dan perubahan data ditolak sementara supaya
                data di cloud tidak tertimpa data kosong.
              </p>
            )}
            {overallMode === 'WRITE_ERROR' && (
              <p className="text-[#991B1B] leading-relaxed">
                Terjadi kegagalan penulisan ke penyimpanan lokal server. Periksa izin direktori (UID 1000), kapasitas
                disk, dan mount volume sebelum melanjutkan operasional.
              </p>
            )}
            {overallMode === 'EPHEMERAL_AT_RISK' && (
              <p className="text-[#92400E] leading-relaxed">
                Aplikasi berjalan pada lingkungan ephemeral (seperti Google AI Studio / container tanpa volume persisten
                terkonfigurasi) dan Cloud Firestore tidak aktif. <strong>Data dapat hilang saat deploy ulang atau container dibuat ulang.</strong>{' '}
                Unduh Backup JSON Lengkap secara berkala atau aktifkan volume persisten pada server TIPD.
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Muat ulang status penyimpanan"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 text-[#1E293B]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          {cloudUnavailable && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void retryRead()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#B45309] rounded-lg hover:bg-[#92400E] disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" /> {busy ? 'Membaca…' : 'Coba Baca Ulang'}
            </button>
          )}
        </div>
      </div>

      {/* 1. Penyimpanan Persisten Server Kampus (Volume/Disk) */}
      {campus && (
        <section className="border-t border-slate-200 pt-4 space-y-2" aria-label="Penyimpanan Persisten Server Kampus">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-bold text-[#093F69] inline-flex items-center gap-1.5">
              <Server className="w-4 h-4 text-[#005F99] shrink-0" />
              <span>1. Penyimpanan Persisten Server Kampus (Volume/Disk) — </span>
              <span className={campusBadge.cls}>{campusBadge.label}</span>
            </h3>
          </div>

          <div className="grid sm:grid-cols-3 gap-2">
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <div className="text-[11px] font-medium text-[#64748B]">Deklarasi Infrastruktur</div>
              <div className="font-semibold text-[#0F172A] mt-0.5">
                {campus.infrastructureDeclaration === 'DECLARED_PERSISTENT'
                  ? 'Volume Persisten Dideklarasikan'
                  : campus.infrastructureDeclaration === 'EPHEMERAL_ENV'
                    ? 'Lingkungan Ephemeral'
                    : 'Belum Dideklarasikan'}
              </div>
              <div className="text-[11px] text-[#64748B] break-words mt-0.5">{campus.declarationSource}</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <div className="text-[11px] font-medium text-[#64748B]">Status Penulisan Data</div>
              <div
                className={`font-semibold mt-0.5 ${
                  campus.writeHealth === 'OK'
                    ? 'text-[#1A9343]'
                    : campus.writeHealth === 'ERROR'
                      ? 'text-[#B91C1C]'
                      : 'text-[#64748B]'
                }`}
              >
                {campus.writeHealth === 'OK'
                  ? 'Berhasil Menulis (Atomik 0600)'
                  : campus.writeHealth === 'ERROR'
                    ? 'Gagal Menulis ke Disk'
                    : 'Belum Ada Penulisan'}
              </div>
              <div className="text-[11px] text-[#64748B] mt-0.5">
                {campus.loadedFromDiskOnBoot ? 'Berhasil dimuat dari disk saat startup' : 'Startup baru (belum ada file sebelumnya)'}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <div className="text-[11px] font-medium text-[#64748B]">Uji Persistensi Recreate Container</div>
              <div
                className={`font-semibold mt-0.5 ${
                  campus.recreateVerification === 'VERIFIED'
                    ? 'text-[#1A9343]'
                    : campus.recreateVerification === 'UNVERIFIED'
                      ? 'text-[#B45309]'
                      : 'text-[#64748B]'
                }`}
              >
                {campus.recreateVerification === 'VERIFIED'
                  ? 'Terverifikasi Pasca-Recreate'
                  : campus.recreateVerification === 'UNVERIFIED'
                    ? 'Belum Diverifikasi'
                    : 'Tidak Berlaku (Non-Persisten)'}
              </div>
              <div className="text-[11px] text-[#64748B] mt-0.5">
                {campus.recreateVerifiedAt
                  ? `Diverifikasi: ${formatDateTimeWita(campus.recreateVerifiedAt)}`
                  : campus.infrastructureDeclaration === 'DECLARED_PERSISTENT'
                    ? 'Isi SIMAHAD_PERSISTENCE_VERIFIED_AT setelah uji recreate'
                    : 'Aktifkan volume persisten di server TIPD'}
              </div>
            </div>
          </div>

          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-[#475569]">
            <div className="sm:col-span-2">
              <dt className="inline font-medium">Lokasi direktori data: </dt>
              <dd className="inline font-mono text-[11px] break-all">{campus.dataDir}</dd>
            </div>
            <div>
              <dt className="inline font-medium">Tersimpan terakhir: </dt>
              <dd className="inline">
                {campus.lastSavedAt ? formatDateTimeWita(campus.lastSavedAt) : 'belum pernah'}
                {campus.pendingLocalWrite ? ' · menunggu tulis tertunda' : ''}
              </dd>
            </div>
            <div>
              <dt className="inline font-medium">Ukuran database utama: </dt>
              <dd className="inline">
                {formatSize(campus.storeBytes)}
                {campus.mirrorExists ? ` (mirror: ${formatSize(campus.mirrorBytes)})` : ' (mirror belum ada)'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="inline font-medium">Snapshot harian lokal (14 hari): </dt>
              <dd className="inline">
                {campus.dailySnapshotCount} arsip
                {campus.latestDailySnapshot ? ` · terbaru: ${campus.latestDailySnapshot}` : ''}
              </dd>
            </div>
          </dl>

          {campus.lastWriteError && (
            <p className="text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              Kesalahan penulisan lokal{campus.lastWriteErrorAt ? ` (${formatDateTimeWita(campus.lastWriteErrorAt)})` : ''}:{' '}
              {campus.lastWriteError}
            </p>
          )}
        </section>
      )}

      {/* 2. Sinkronisasi Cloud Firestore (Opsional) */}
      <section className="border-t border-slate-200 pt-4 space-y-2" aria-label="Sinkronisasi Cloud Firestore Opsional">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="font-bold text-[#093F69] inline-flex items-center gap-1.5">
            <Cloud className="w-4 h-4 text-[#005F99] shrink-0" />
            <span>2. Sinkronisasi Cloud Firestore (Opsional) — </span>
            <span
              className={
                cloudActive
                  ? 'text-[#1A9343]'
                  : cloudUnavailable
                    ? 'text-[#B45309]'
                    : 'text-[#64748B]'
              }
            >
              {cloudActive
                ? 'AKTIF (Lapisan Tambahan)'
                : cloudUnavailable
                  ? 'DATA CLOUD BELUM TERBACA'
                  : 'NONAKTIF (Opsional)'}
            </span>
          </h3>
          {cloudActive && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveNow()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-60 whitespace-nowrap"
            >
              <CloudUpload className="w-3.5 h-3.5" /> {busy ? 'Menyimpan…' : 'Simpan ke Cloud Sekarang'}
            </button>
          )}
        </div>

        {!cloudActive && !cloudUnavailable && (
          <p className="text-[#64748B]">
            Cloud Firestore server snapshot tidak diaktifkan ({status.reason || 'mode mandiri server kampus'}). Fitur
            ini opsional dan tidak diwajibkan apabila SIMA’HAD berjalan menggunakan penyimpanan persisten server TIPD.
          </p>
        )}

        <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-[#475569]">
          <div>
            <dt className="inline font-medium">Tersimpan terakhir di cloud: </dt>
            <dd className="inline">
              {status.lastSavedAt ? formatDateTimeWita(status.lastSavedAt) : '-'}
              {status.pendingSave ? ' · ada perubahan menunggu dikirim' : ''}
            </dd>
          </div>
          <div>
            <dt className="inline font-medium">Ukuran salinan cloud: </dt>
            <dd className="inline">{formatSize(status.lastSavedBytes)}</dd>
          </div>
          <div>
            <dt className="inline font-medium">Status saat startup: </dt>
            <dd className="inline">
              {status.restoredFromCloud && status.restoredSavedAt
                ? `dipulihkan dari cloud (${formatDateTimeWita(status.restoredSavedAt)})`
                : cloudActive
                  ? 'memakai data lokal terbaru (cloud diperbarui otomatis)'
                  : 'tidak terhubung ke Cloud Firestore server'}
            </dd>
          </div>
          <div>
            <dt className="inline font-medium">Kredensial server: </dt>
            <dd className="inline">{status.credentialSource ? SOURCE_LABELS[status.credentialSource] : 'tidak dipasang'}</dd>
          </div>
          {cloudActive && (
            <div className="sm:col-span-2">
              <dt className="inline font-medium">Kuota dipakai sejak {formatDateTimeWita(status.usage.since)}: </dt>
              <dd className="inline">
                tulis {status.usage.writeUnits.toLocaleString('id-ID')} / 40.000 · baca{' '}
                {status.usage.readUnits.toLocaleString('id-ID')} / 50.000
              </dd>
            </div>
          )}
        </dl>

        {status.quotaPausedUntil && (
          <p className="text-[#B45309]">
            Kuota harian Firestore habis. Perubahan tetap tersimpan di disk server dan akan dikirim ke cloud otomatis
            setelah kuota pulih ({formatDateTimeWita(status.quotaPausedUntil)}).
          </p>
        )}
        {status.conflictDetectedAt && (
          <p className="text-[#B45309]">
            Terdeteksi lebih dari satu server aktif menulis ke cloud ({formatDateTimeWita(status.conflictDetectedAt)}).
            Pastikan hanya 1 instance backend SIMA’HAD yang berjalan.
          </p>
        )}
        {status.lastError && (
          <p className="text-[#B91C1C]">
            Kesalahan cloud terakhir{status.lastErrorAt ? ` (${formatDateTimeWita(status.lastErrorAt)})` : ''}:{' '}
            {status.lastError}
          </p>
        )}
      </section>

      {/* 3. Pencadangan Otomatis Server/NAS */}
      {serverNas && (
        <section className="border-t border-slate-200 pt-4 space-y-2" aria-label="Pencadangan Otomatis Server atau NAS">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-bold text-[#093F69] inline-flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-[#005F99] shrink-0" />
              <span>3. Pencadangan Otomatis Server/NAS — </span>
              <span className={serverNasBadge.cls}>{serverNasBadge.label}</span>
            </h3>
            {nightly?.configured && (
              <button
                type="button"
                disabled={busy || nightly.running}
                onClick={() => void runNightly()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold border border-[#005F99]/40 text-[#005F99] bg-white rounded-lg hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                <Archive className="w-3.5 h-3.5" /> {nightly.running ? 'Mencadangkan…' : 'Cadangkan Sekarang'}
              </button>
            )}
          </div>

          {serverNas.configured ? (
            <>
              <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-[#475569]">
                <div className="sm:col-span-2">
                  <dt className="inline font-medium">Lokasi folder backup: </dt>
                  <dd className="inline font-mono text-[11px] break-all">{serverNas.copyDir}</dd>
                </div>
                <div>
                  <dt className="inline font-medium">Jumlah arsip (.json.gz): </dt>
                  <dd className="inline">
                    {serverNas.archiveCount !== null ? `${serverNas.archiveCount} arsip` : 'tidak terbaca'} (retensi maks.{' '}
                    {serverNas.keep})
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium">Tipe media tujuan: </dt>
                  <dd className="inline">
                    {serverNas.targetType === 'SEPARATE_DISK_OR_NAS'
                      ? 'Disk terpisah / NAS kampus'
                      : 'Volume lokal server'}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium">Berhasil terakhir: </dt>
                  <dd className="inline">
                    {serverNas.lastSuccessAt ? formatDateTimeWita(serverNas.lastSuccessAt) : 'belum pernah'}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium">Jadwal berikutnya: </dt>
                  <dd className="inline">{serverNas.nextRunAt ? formatDateTimeWita(serverNas.nextRunAt) : '-'}</dd>
                </div>
                {serverNas.lastFileName && (
                  <div className="sm:col-span-2">
                    <dt className="inline font-medium">Berkas terakhir: </dt>
                    <dd className="inline break-all">
                      {serverNas.lastFileName} ({formatSize(serverNas.lastBytes)})
                    </dd>
                  </div>
                )}
              </dl>
              {serverNas.sameDirAsData && (
                <p className="text-[#B45309]">
                  Peringatan: Folder backup menunjuk ke direktori yang sama dengan data utama. Arahkan{' '}
                  <code className="font-mono text-[11px]">SIMAHAD_BACKUP_SOURCE</code> ke disk atau NAS terpisah.
                </p>
              )}
              {!serverNas.sameDirAsData && serverNas.targetType === 'LOCAL_VOLUME' && (
                <p className="text-[#64748B]">
                  Catatan TIPD: Untuk ketahanan terhadap kerusakan disk fisik, arahkan mount{' '}
                  <code className="font-mono text-[11px]">/var/lib/simahad/backups</code> ke disk eksternal atau NAS
                  terpisah dan atur <code className="font-mono text-[11px]">SIMAHAD_BACKUP_TARGET_TYPE=SEPARATE_DISK_OR_NAS</code>.
                </p>
              )}
              {serverNas.lastResult && (
                <p className={serverNas.lastResult.ok ? 'text-[#1A9343]' : 'text-[#B91C1C]'}>
                  Hasil terakhir: {serverNas.lastResult.message}
                </p>
              )}
            </>
          ) : (
            <p className="text-[#64748B]">
              Folder cadangan malam otomatis (<code className="font-mono text-[11px]">BACKUP_COPY_DIR</code>) belum
              diatur di server ini. Pada server Docker TIPD, atur variabel tersebut ke mount disk/NAS kampus.
            </p>
          )}
        </section>
      )}

      {/* 4. Pencadangan Google Drive (Opsional) */}
      {driveServer && (
        <section className="border-t border-slate-200 pt-4 space-y-2" aria-label="Pencadangan Google Drive Opsional">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-bold text-[#093F69] inline-flex items-center gap-1.5">
              <CloudUpload className="w-4 h-4 text-[#005F99] shrink-0" />
              <span>4. Pencadangan Google Drive (Opsional) — </span>
              <span className={driveServerBadge.cls}>{driveServerBadge.label}</span>
            </h3>
          </div>

          {driveServer.configured ? (
            <>
              <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-[#475569]">
                <div>
                  <dt className="inline font-medium">Mode autentikasi server: </dt>
                  <dd className="inline">
                    {driveServer.authMode === 'OAUTH' ? 'OAuth Akun Google Ma’had' : 'Akun Layanan (Shared Drive)'}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium">Jadwal &amp; retensi: </dt>
                  <dd className="inline">
                    Pukul {String(driveServer.hourWita).padStart(2, '0')}.00 WITA · {driveServer.keep} arsip terbaru
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium">Berhasil terakhir: </dt>
                  <dd className="inline">
                    {driveServer.lastSuccessAt ? formatDateTimeWita(driveServer.lastSuccessAt) : 'belum pernah'}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium">Jadwal berikutnya: </dt>
                  <dd className="inline">{driveServer.nextRunAt ? formatDateTimeWita(driveServer.nextRunAt) : '-'}</dd>
                </div>
                {driveServer.lastFileName && (
                  <div className="sm:col-span-2">
                    <dt className="inline font-medium">Berkas terakhir terunggah: </dt>
                    <dd className="inline break-all">
                      {driveServer.lastFileName} ({formatSize(driveServer.lastBytes)})
                    </dd>
                  </div>
                )}
              </dl>
              {driveServer.lastResult && (
                <p className={driveServer.lastResult.ok ? 'text-[#1A9343]' : 'text-[#B91C1C]'}>
                  Hasil terakhir Google Drive: {driveServer.lastResult.message}
                </p>
              )}
            </>
          ) : (
            <p className="text-[#64748B]">
              Pencadangan malam server ke Google Drive bersifat opsional dan saat ini tidak diaktifkan. Super Admin
              tetap dapat menggunakan pencadangan Google Drive sesi browser pada kartu di bawah jika diperlukan.
            </p>
          )}
          {driveServer.configProblems.map((p) => (
            <p key={p} className="text-[#B45309]">
              Pengaturan Google Drive belum lengkap: {p}
            </p>
          ))}
        </section>
      )}

      {/* 5. Backup dan Restore Manual */}
      {manual && (
        <section className="border-t border-slate-200 pt-4 space-y-2" aria-label="Backup dan Restore Manual">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-bold text-[#093F69] inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#1A9343] shrink-0" />
              <span>5. Backup dan Restore Manual — </span>
              <span className="text-[#1A9343]">TERSEDIA (JSON / .json.gz)</span>
            </h3>
            {onDownloadManualBackup && (
              <button
                type="button"
                disabled={manualBackupBusy || busy}
                onClick={onDownloadManualBackup}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold border border-[#005F99]/40 text-[#005F99] bg-white rounded-lg hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" /> Unduh Backup JSON
              </button>
            )}
          </div>
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-[#475569]">
            <div>
              <dt className="inline font-medium">Unduh Backup terakhir: </dt>
              <dd className="inline">
                {manual.lastExportAt
                  ? `${formatDateTimeWita(manual.lastExportAt)}${manual.lastExportBy ? ` (${manual.lastExportBy})` : ''}`
                  : 'belum tercatat pada log audit'}
              </dd>
            </div>
            <div>
              <dt className="inline font-medium">Pemulihan (Restore) terakhir: </dt>
              <dd className="inline">
                {manual.lastRestoreAt
                  ? `${formatDateTimeWita(manual.lastRestoreAt)}${manual.lastRestoreBy ? ` (${manual.lastRestoreBy})` : ''}`
                  : 'belum pernah dilakukan'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="inline font-medium">Cakupan dataset aktif: </dt>
              <dd className="inline">
                {manual.currentUsers.toLocaleString('id-ID')} akun ·{' '}
                {manual.currentStudents.toLocaleString('id-ID')} mahasantri ·{' '}
                {manual.currentAttendances.toLocaleString('id-ID')} presensi (termasuk kata sandi tersandi &amp; media).
                Gunakan tombol <strong>Unduh Backup JSON Lengkap</strong> atau <strong>Pulihkan dari Backup</strong> pada
                kartu Kunci Proteksi di bawah untuk ekspor dan pemulihan penuh.
              </dd>
            </div>
          </dl>
        </section>
      )}
    </div>
  );
}
