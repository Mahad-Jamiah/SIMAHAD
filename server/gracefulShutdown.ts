/**
 * Pengendali Graceful Shutdown SIMA'HAD untuk SIGTERM dan SIGINT.
 *
 * Urutan eksekusi yang dijamin:
 *   1. Mencegah eksekusi shutdown ganda (idempotent).
 *   2. Menghentikan penerimaan koneksi HTTP baru & menutup koneksi idle.
 *   3. Menunggu permintaan HTTP aktif selesai dalam batas waktu aman.
 *   4. Menghentikan timer/pekerjaan latar belakang & menunggu pekerjaan berjalan selesai.
 *   5. Menyimpan seluruh perubahan data terakhir ke disk SETELAH request aktif selesai.
 *   6. Melakukan flush Cloud Snapshot apabila aktif.
 *   7. Mengakhiri proses secara bersih dalam batas stop_grace_period Docker atau mencatat
 *      kegagalan secara eksplisit sebelum keluar dengan kode non-zero.
 */

export interface GracefulShutdownHooks {
  /** Menghentikan penerimaan koneksi HTTP baru & menunggu request aktif selesai. */
  drainHttpServer: (timeoutMs: number) => Promise<{ drained: boolean; forcedConnections: number }>;
  /** Menghentikan timer/scheduler berkala (retention, retry cloud, jadwal nightly backup). */
  stopBackgroundSchedulers: () => void;
  /** Menunggu pekerjaan latar belakang yang sedang aktif (mis. nightly backup) selesai. */
  waitForBackgroundJobs?: (timeoutMs: number) => Promise<boolean>;
  /** Menyimpan seluruh data terakhir ke penyimpanan lokal persisten. */
  persistLocalFinal: () => { ok: boolean; error?: string };
  /** Melakukan flush Cloud Snapshot jika aktif. */
  flushCloudSnapshot: () => Promise<boolean>;
  /** Menutup resource tambahan (mis. Vite dev server saat pengembangan). */
  closeExtraResources?: () => Promise<void>;
  /** Fungsi keluar proses (default: process.exit). */
  exit: (code: number) => void;
  /** Logger standar & error. */
  log?: (msg: string) => void;
  logError?: (msg: string) => void;
  /** Batas waktu total shutdown (default 25.000 ms — aman di bawah stop_grace_period Docker 30s). */
  totalTimeoutMs?: number;
  /** Batas waktu menunggu permintaan HTTP aktif (default 12.000 ms). */
  httpDrainTimeoutMs?: number;
  /** Batas waktu menunggu pekerjaan background aktif (default 5.000 ms). */
  backgroundWaitTimeoutMs?: number;
}

export interface ShutdownOutcome {
  signal: string;
  clean: boolean;
  exitCode: number;
  durationMs: number;
  errors: string[];
}

export interface GracefulShutdownController {
  readonly isShuttingDown: boolean;
  shutdown: (signal: string) => Promise<ShutdownOutcome>;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<{ timedOut: false; value: T } | { timedOut: true }> {
  const safeMs = Math.max(50, ms);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve({ timedOut: true }), safeMs);
    timer.unref?.();
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve({ timedOut: false, value });
      },
      (err) => {
        clearTimeout(timer);
        reject(new Error(`${label}: ${err instanceof Error ? err.message : String(err)}`));
      }
    );
  });
}

export function createGracefulShutdownController(hooks: GracefulShutdownHooks): GracefulShutdownController {
  const totalTimeoutMs = Math.max(500, hooks.totalTimeoutMs ?? 25_000);
  const httpDrainTimeoutMs = Math.max(100, Math.min(hooks.httpDrainTimeoutMs ?? 12_000, Math.floor(totalTimeoutMs * 0.6)));
  const backgroundWaitTimeoutMs = Math.max(100, Math.min(hooks.backgroundWaitTimeoutMs ?? 5_000, Math.floor(totalTimeoutMs * 0.3)));
  const log = hooks.log ?? ((m: string) => console.log(`[SIMA’HAD Shutdown] ${m}`));
  const logError = hooks.logError ?? ((m: string) => console.error(`[SIMA’HAD Shutdown] ${m}`));

  let shuttingDown = false;
  let activePromise: Promise<ShutdownOutcome> | null = null;

  async function runShutdown(signal: string): Promise<ShutdownOutcome> {
    const startedAt = Date.now();
    const deadline = startedAt + totalTimeoutMs;
    const errors: string[] = [];
    let exited = false;

    const remainingMs = () => Math.max(50, deadline - Date.now());

    const hardGuard = setTimeout(() => {
      if (exited) return;
      exited = true;
      const msg = `Graceful shutdown melebihi batas waktu ${totalTimeoutMs}ms setelah sinyal ${signal}; proses dihentikan paksa agar tidak melampaui stop_grace_period.`;
      errors.push(msg);
      logError(msg);
      hooks.exit(1);
    }, totalTimeoutMs);
    hardGuard.unref?.();

    log(`Menerima sinyal ${signal}. Memulai proses penghentian aman (batas waktu ${totalTimeoutMs}ms)...`);

    try {
      // 1. Hentikan seluruh scheduler latar belakang agar tidak memicu pekerjaan baru
      try {
        hooks.stopBackgroundSchedulers();
      } catch (err) {
        const msg = `Gagal menghentikan scheduler latar belakang: ${err instanceof Error ? err.message : String(err)}`;
        errors.push(msg);
        logError(msg);
      }

      // 2. Hentikan penerimaan koneksi baru & tunggu permintaan HTTP aktif selesai
      try {
        const drainLimit = Math.min(httpDrainTimeoutMs, remainingMs());
        const drainResult = await hooks.drainHttpServer(drainLimit);
        if (!drainResult.drained) {
          const msg = `Batas tunggu permintaan HTTP (${drainLimit}ms) tercapai; ${drainResult.forcedConnections} koneksi sisa ditutup paksa.`;
          errors.push(msg);
          logError(msg);
        } else {
          log('Seluruh permintaan HTTP aktif selesai dan port server telah ditutup.');
        }
      } catch (err) {
        const msg = `Kesalahan saat menutup server HTTP: ${err instanceof Error ? err.message : String(err)}`;
        errors.push(msg);
        logError(msg);
      }

      // 3. Tunggu pekerjaan background yang sudah terlanjur berjalan (mis. Nightly Backup)
      if (hooks.waitForBackgroundJobs) {
        try {
          const bgLimit = Math.min(backgroundWaitTimeoutMs, remainingMs());
          const bgOk = await hooks.waitForBackgroundJobs(bgLimit);
          if (!bgOk) {
            const msg = `Pekerjaan latar belakang belum selesai dalam ${bgLimit}ms; melanjutkan penyimpanan final.`;
            errors.push(msg);
            logError(msg);
          }
        } catch (err) {
          const msg = `Kesalahan saat menunggu pekerjaan latar belakang: ${err instanceof Error ? err.message : String(err)}`;
          errors.push(msg);
          logError(msg);
        }
      }

      // 4. Simpan seluruh perubahan data terakhir ke penyimpanan lokal SETELAH request aktif selesai
      try {
        const saveRes = hooks.persistLocalFinal();
        if (!saveRes.ok) {
          const msg = `Penyimpanan lokal final GAGAL: ${saveRes.error || 'kesalahan tulis disk tidak diketahui'}`;
          errors.push(msg);
          logError(msg);
        } else {
          log('Seluruh perubahan data terakhir berhasil disimpan ke penyimpanan lokal.');
        }
      } catch (err) {
        const msg = `Exception saat penyimpanan lokal final: ${err instanceof Error ? err.message : String(err)}`;
        errors.push(msg);
        logError(msg);
      }

      // 5. Flush Cloud Snapshot jika aktif (dibatasi sisa waktu grace period)
      try {
        const cloudBudget = Math.max(100, remainingMs() - 250);
        const cloudOutcome = await withTimeout(hooks.flushCloudSnapshot(), cloudBudget, 'Cloud Snapshot flush');
        if (cloudOutcome.timedOut) {
          const msg = `Flush Cloud Snapshot melampaui sisa waktu (${cloudBudget}ms). Data lokal sudah diamankan.`;
          errors.push(msg);
          logError(msg);
        }
      } catch (err) {
        const msg = `Kesalahan saat flush Cloud Snapshot: ${err instanceof Error ? err.message : String(err)}`;
        errors.push(msg);
        logError(msg);
      }

      // 6. Tutup resource tambahan (mis. Vite dev middleware)
      if (hooks.closeExtraResources) {
        try {
          await withTimeout(hooks.closeExtraResources(), Math.min(2000, remainingMs()), 'Close extra resources');
        } catch {
          // non-fatal during shutdown
        }
      }
    } finally {
      clearTimeout(hardGuard);
    }

    const durationMs = Date.now() - startedAt;
    const clean = errors.length === 0;
    const exitCode = clean ? 0 : 1;

    if (clean) {
      log(`Penghentian aman selesai dalam ${durationMs}ms (exit code 0).`);
    } else {
      logError(`Penghentian selesai dengan ${errors.length} peringatan/kegagalan dalam ${durationMs}ms (exit code ${exitCode}).`);
    }

    if (!exited) {
      exited = true;
      hooks.exit(exitCode);
    }

    return { signal, clean, exitCode, durationMs, errors };
  }

  return {
    get isShuttingDown(): boolean {
      return shuttingDown;
    },
    shutdown(signal: string): Promise<ShutdownOutcome> {
      if (shuttingDown && activePromise) {
        log(`Sinyal ${signal} diabaikan karena proses shutdown sudah berjalan.`);
        return activePromise;
      }
      shuttingDown = true;
      activePromise = runShutdown(signal);
      return activePromise;
    },
  };
}
