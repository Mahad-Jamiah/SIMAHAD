/**
 * Cadangan otomatis setiap malam, dijalankan oleh server (tidak perlu ada yang login).
 *
 * Isi cadangan sama dengan "Unduh Backup JSON Lengkap" (data + hash kata sandi), dikompresi
 * gzip (.json.gz) dan dapat dipulihkan dari menu Pengaturan → Data & Sistem.
 *
 * Tujuan cadangan (bisa lebih dari satu; diatur lewat variabel lingkungan server):
 *   - BACKUP_COPY_DIR        Folder lain, mis. disk cadangan/NAS kampus yang dipasang di server.
 *   - Google Drive           DRIVE_BACKUP_FOLDER_ID + salah satu kredensial:
 *       a. GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, GOOGLE_DRIVE_REFRESH_TOKEN
 *          (akun Google Ma'had biasa), atau
 *       b. DRIVE_SERVICE_ACCOUNT / FIREBASE_SERVICE_ACCOUNT (akun layanan; folder harus berada
 *          di Shared Drive karena akun layanan tidak memiliki kuota penyimpanan sendiri).
 * Pengaturan lain: NIGHTLY_BACKUP_HOUR_WITA (default 1 = pukul 01.00 WITA),
 * BACKUP_KEEP (jumlah cadangan yang disimpan per tujuan, default 30).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fetchServiceAccountToken, fetchWithTimeout, parseServiceAccount, type ServiceAccountKey } from './cloudSnapshot.ts';

export const NIGHTLY_FILE_PREFIX = 'SIMAHAD_Nightly_';
const WITA_OFFSET_MS = 8 * 3600 * 1000;
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
/** Alamat API Google (dapat diganti untuk pengujian lewat DRIVE_API_BASE_FOR_TESTS). */
const API = { oauth: 'https://oauth2.googleapis.com', drive: 'https://www.googleapis.com', upload: 'https://www.googleapis.com' };

export interface NightlyTargetResult {
  target: 'COPY_DIR' | 'GOOGLE_DRIVE';
  ok: boolean;
  message: string;
}

export interface NightlyBackupStatus {
  configured: boolean;
  hourWita: number;
  keep: number;
  targets: { copyDir: string | null; drive: 'OAUTH' | 'SERVICE_ACCOUNT' | null };
  /** Pengaturan yang terpasang tetapi tidak lengkap/tidak valid. */
  configProblems: string[];
  running: boolean;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastFileName: string | null;
  lastBytes: number | null;
  lastResults: NightlyTargetResult[];
  nextRunAt: string | null;
}

/** Tanggal WITA (YYYY-MM-DD) dan jam WITA dari waktu UTC. */
export function witaParts(ms: number): { day: string; hour: number } {
  const d = new Date(ms + WITA_OFFSET_MS);
  return { day: d.toISOString().slice(0, 10), hour: d.getUTCHours() };
}

/** Apakah cadangan malam ini sudah waktunya dijalankan. */
export function isBackupDue(nowMs: number, hourWita: number, lastSuccessAt: string | null, lastAttemptAt: string | null): boolean {
  const now = witaParts(nowMs);
  if (now.hour < hourWita) return false;
  if (lastSuccessAt && witaParts(Date.parse(lastSuccessAt)).day === now.day) return false;
  // Setelah gagal, coba lagi paling cepat 1 jam kemudian.
  if (lastAttemptAt && nowMs - Date.parse(lastAttemptAt) < 3600 * 1000) return false;
  return true;
}

export function nextBackupRunMs(nowMs: number, hourWita: number, lastSuccessAt: string | null): number {
  const now = witaParts(nowMs);
  const todayAt = Date.parse(`${now.day}T${String(hourWita).padStart(2, '0')}:00:00+08:00`);
  const doneToday = lastSuccessAt && witaParts(Date.parse(lastSuccessAt)).day === now.day;
  if (!doneToday && nowMs < todayAt) return todayAt;
  if (!doneToday) return nowMs;
  return todayAt + 24 * 3600 * 1000;
}

export function nightlyFileName(nowMs: number): string {
  const d = new Date(nowMs + WITA_OFFSET_MS).toISOString();
  return `${NIGHTLY_FILE_PREFIX}${d.slice(0, 10)}_${d.slice(11, 13)}${d.slice(14, 16)}WITA.json.gz`;
}

/** Simpan hanya `keep` cadangan terbaru (nama berawalan NIGHTLY_FILE_PREFIX). */
export function selectOldBackups(names: string[], keep: number): string[] {
  return names
    .filter((n) => n.startsWith(NIGHTLY_FILE_PREFIX))
    .sort()
    .reverse()
    .slice(keep);
}

interface DriveAuth {
  kind: 'OAUTH' | 'SERVICE_ACCOUNT';
  getToken: () => Promise<string>;
}

function createDriveAuth(env: NodeJS.ProcessEnv, problems: string[]): DriveAuth | null {
  const { GOOGLE_DRIVE_CLIENT_ID: id, GOOGLE_DRIVE_CLIENT_SECRET: secret, GOOGLE_DRIVE_REFRESH_TOKEN: refresh } = env;
  let cached: { token: string; expiresAt: number } | null = null;
  const reuse = () => (cached && Date.now() < cached.expiresAt - 60_000 ? cached.token : null);
  if (id || secret || refresh) {
    if (!id || !secret || !refresh) {
      problems.push('GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, dan GOOGLE_DRIVE_REFRESH_TOKEN harus dipasang ketiganya.');
      return null;
    }
    return {
      kind: 'OAUTH',
      getToken: async () => {
        const hit = reuse();
        if (hit) return hit;
        const res = await fetchWithTimeout(
          `${API.oauth}/token`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: refresh, grant_type: 'refresh_token' }).toString(),
          },
          10_000
        );
        if (!res.ok) throw new Error(`Google menolak token Drive (HTTP ${res.status}). Periksa GOOGLE_DRIVE_REFRESH_TOKEN.`);
        const json = (await res.json()) as { access_token: string; expires_in: number };
        cached = { token: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
        return json.access_token;
      },
    };
  }
  const rawSa = env.DRIVE_SERVICE_ACCOUNT || env.FIREBASE_SERVICE_ACCOUNT;
  if (rawSa) {
    const sa: ServiceAccountKey | null = parseServiceAccount(rawSa);
    if (!sa) {
      problems.push('Kunci akun layanan untuk Google Drive tidak valid.');
      return null;
    }
    return {
      kind: 'SERVICE_ACCOUNT',
      getToken: async () => {
        const hit = reuse();
        if (hit) return hit;
        cached = await fetchServiceAccountToken(sa, DRIVE_SCOPE);
        return cached.token;
      },
    };
  }
  problems.push('DRIVE_BACKUP_FOLDER_ID terpasang tetapi kredensial Google Drive belum ada.');
  return null;
}

function summarizeDriveBody(body: string): string {
  const trimmed = (body || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed) as { error?: { message?: string } | string };
    if (typeof parsed?.error === 'string') return parsed.error.slice(0, 160);
    if (parsed?.error?.message) return parsed.error.message.slice(0, 160);
  } catch {
    // not JSON
  }
  return trimmed.replace(/\s+/g, ' ').slice(0, 160);
}

async function driveJson<T>(auth: DriveAuth, url: string, init: RequestInit = {}): Promise<T> {
  const token = await auth.getToken();
  const res = await fetchWithTimeout(url, { ...init, headers: { ...(init.headers ?? {}), authorization: `Bearer ${token}` } }, 120_000);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const summary = summarizeDriveBody(body);
    throw new Error(`Google Drive menjawab HTTP ${res.status}${summary ? `: ${summary}` : ''}`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

async function uploadToDrive(auth: DriveAuth, folderId: string, name: string, data: Buffer): Promise<string> {
  const token = await auth.getToken();
  // Unggahan "resumable" (mendukung berkas besar; unggahan multipart dibatasi 5 MB).
  const start = await fetchWithTimeout(
    `${API.upload}/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json; charset=UTF-8',
        'x-upload-content-type': 'application/gzip',
        'x-upload-content-length': String(data.length),
      },
      body: JSON.stringify({ name, parents: [folderId], mimeType: 'application/gzip' }),
    },
    30_000
  );
  const location = start.headers.get('location');
  if (!start.ok || !location) {
    const body = await start.text().catch(() => '');
    const summary = summarizeDriveBody(body);
    throw new Error(
      start.status === 404
        ? 'Folder Google Drive (DRIVE_BACKUP_FOLDER_ID) tidak ditemukan atau belum dibagikan ke akun pengunggah.'
        : `Google Drive menolak unggahan (HTTP ${start.status}${summary ? `: ${summary}` : ''}).`
    );
  }
  const put = await fetchWithTimeout(
    location,
    { method: 'PUT', headers: { 'content-type': 'application/gzip' }, body: new Uint8Array(data) },
    10 * 60_000
  );
  if (!put.ok) {
    const body = await put.text().catch(() => '');
    throw new Error(
      /storageQuotaExceeded/.test(body)
        ? 'Akun layanan tidak memiliki kuota Drive. Gunakan folder di Shared Drive, atau kredensial akun Google Ma’had (refresh token).'
        : `Unggahan ke Google Drive gagal (HTTP ${put.status}).`
    );
  }
  const json = (await put.json()) as { id: string };
  return json.id;
}

async function pruneDrive(auth: DriveAuth, folderId: string, keep: number): Promise<number> {
  const q = encodeURIComponent(`'${folderId.replace(/'/g, '')}' in parents and name contains '${NIGHTLY_FILE_PREFIX}' and trashed = false`);
  const list = await driveJson<{ files?: Array<{ id: string; name: string }> }>(
    auth,
    `${API.drive}/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true`
  );
  const files = list.files ?? [];
  const old = new Set(selectOldBackups(files.map((f) => f.name), keep));
  let removed = 0;
  for (const f of files) {
    if (!old.has(f.name)) continue;
    await driveJson(auth, `${API.drive}/drive/v3/files/${encodeURIComponent(f.id)}?supportsAllDrives=true`, { method: 'DELETE' });
    removed++;
  }
  return removed;
}

export interface NightlyBackupOptions {
  env?: NodeJS.ProcessEnv;
  /** Berkas status (agar riwayat bertahan saat server dinyalakan ulang). */
  statusFile: string;
  /** Isi cadangan (objek JSON lengkap). */
  buildBackup: () => unknown;
  /** false bila data belum siap (mis. data cloud belum terbaca): cadangan ditunda. */
  isDataReady?: () => boolean;
  log?: (msg: string) => void;
  now?: () => number;
}

export class NightlyBackupService {
  readonly status: NightlyBackupStatus;
  private readonly copyDir: string | null;
  private readonly driveFolder: string | null;
  private readonly drive: DriveAuth | null;
  private readonly opts: NightlyBackupOptions;
  private readonly log: (msg: string) => void;
  private readonly now: () => number;
  private lastAttemptAt: string | null = null;
  private timer: NodeJS.Timeout | null = null;
  private inFlightRun: Promise<NightlyBackupStatus> | null = null;

  constructor(opts: NightlyBackupOptions) {
    const env = opts.env ?? process.env;
    if (env.DRIVE_API_BASE_FOR_TESTS) API.oauth = API.drive = API.upload = env.DRIVE_API_BASE_FOR_TESTS;
    this.opts = opts;
    this.log = opts.log ?? ((m) => console.log(`[SIMA’HAD Cadangan Malam] ${m}`));
    this.now = opts.now ?? Date.now;
    const problems: string[] = [];
    this.copyDir = env.BACKUP_COPY_DIR?.trim() ? path.resolve(env.BACKUP_COPY_DIR.trim()) : null;
    this.driveFolder = env.DRIVE_BACKUP_FOLDER_ID?.trim() || null;
    const driveCredsSet = Boolean(env.GOOGLE_DRIVE_REFRESH_TOKEN || env.GOOGLE_DRIVE_CLIENT_ID || env.DRIVE_SERVICE_ACCOUNT);
    this.drive = this.driveFolder ? createDriveAuth(env, problems) : null;
    if (!this.driveFolder && driveCredsSet) problems.push('Kredensial Google Drive terpasang tetapi DRIVE_BACKUP_FOLDER_ID belum diisi.');
    const hour = Number(env.NIGHTLY_BACKUP_HOUR_WITA);
    const keep = Number(env.BACKUP_KEEP);
    let saved: Partial<NightlyBackupStatus> = {};
    try {
      saved = JSON.parse(fs.readFileSync(opts.statusFile, 'utf-8')) as Partial<NightlyBackupStatus>;
    } catch {
      // belum ada riwayat
    }
    this.status = {
      configured: Boolean(this.copyDir || this.drive),
      hourWita: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 1,
      keep: Number.isInteger(keep) && keep >= 3 ? keep : 30,
      targets: { copyDir: this.copyDir, drive: this.drive?.kind ?? null },
      configProblems: problems,
      running: false,
      lastRunAt: saved.lastRunAt ?? null,
      lastSuccessAt: saved.lastSuccessAt ?? null,
      lastFileName: saved.lastFileName ?? null,
      lastBytes: saved.lastBytes ?? null,
      lastResults: Array.isArray(saved.lastResults) ? saved.lastResults : [],
      nextRunAt: null,
    };
    this.refreshNext();
  }

  private refreshNext(): void {
    this.status.nextRunAt = this.status.configured
      ? new Date(nextBackupRunMs(this.now(), this.status.hourWita, this.status.lastSuccessAt)).toISOString()
      : null;
  }

  /** Mulai pemeriksaan berkala (setiap 10 menit). */
  start(): void {
    if (!this.status.configured || this.timer) return;
    this.timer = setInterval(() => void this.tick(), 10 * 60_000);
    this.timer.unref?.();
    void this.tick();
  }

  /** Hentikan penjadwalan berkala saat proses graceful shutdown. */
  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Tunggu cadangan malam yang sedang berjalan selesai dalam batas waktu tertentu. */
  async waitForIdle(timeoutMs = 5000): Promise<boolean> {
    if (!this.inFlightRun) return true;
    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), Math.max(50, timeoutMs));
      timer.unref?.();
      this.inFlightRun!.finally(() => {
        clearTimeout(timer);
        resolve(true);
      });
    });
  }

  async tick(): Promise<void> {
    if (this.status.running || (this.opts.isDataReady && !this.opts.isDataReady())) return;
    if (!isBackupDue(this.now(), this.status.hourWita, this.status.lastSuccessAt, this.lastAttemptAt)) return;
    await this.runNow();
  }

  /** Jalankan cadangan sekarang (juga dari tombol Super Admin). */
  async runNow(): Promise<NightlyBackupStatus> {
    if (!this.status.configured || this.status.running) return this.status;
    if (this.opts.isDataReady && !this.opts.isDataReady()) {
      this.status.lastResults = [{ target: this.copyDir ? 'COPY_DIR' : 'GOOGLE_DRIVE', ok: false, message: 'Data belum siap (data cloud belum terbaca); cadangan ditunda.' }];
      return this.status;
    }
    const exec = this.executeRunNow();
    this.inFlightRun = exec;
    try {
      return await exec;
    } finally {
      if (this.inFlightRun === exec) this.inFlightRun = null;
    }
  }

  private async executeRunNow(): Promise<NightlyBackupStatus> {
    this.status.running = true;
    const startedMs = this.now();
    this.lastAttemptAt = new Date(startedMs).toISOString();
    const results: NightlyTargetResult[] = [];
    try {
      const name = nightlyFileName(startedMs);
      const data = zlib.gzipSync(Buffer.from(JSON.stringify(this.opts.buildBackup()), 'utf-8'), { level: 6 });
      if (this.copyDir) {
        try {
          fs.mkdirSync(this.copyDir, { recursive: true });
          const tmp = path.join(this.copyDir, `.${name}.tmp`);
          fs.writeFileSync(tmp, data);
          fs.renameSync(tmp, path.join(this.copyDir, name));
          let removed = 0;
          for (const old of selectOldBackups(fs.readdirSync(this.copyDir), this.status.keep)) {
            fs.rmSync(path.join(this.copyDir, old), { force: true });
            removed++;
          }
          results.push({ target: 'COPY_DIR', ok: true, message: `Tersimpan di ${this.copyDir}${removed ? ` (${removed} cadangan lama dihapus)` : ''}.` });
        } catch (err) {
          results.push({ target: 'COPY_DIR', ok: false, message: `Gagal menulis ke ${this.copyDir}: ${err instanceof Error ? err.message : String(err)}` });
        }
      }
      if (this.drive && this.driveFolder) {
        try {
          await uploadToDrive(this.drive, this.driveFolder, name, data);
          let note = '';
          try {
            const removed = await pruneDrive(this.drive, this.driveFolder, this.status.keep);
            if (removed) note = ` (${removed} cadangan lama dihapus)`;
          } catch (err) {
            note = ` (cadangan lama belum terhapus: ${err instanceof Error ? err.message : String(err)})`;
          }
          results.push({ target: 'GOOGLE_DRIVE', ok: true, message: `Terunggah ke Google Drive${note}.` });
        } catch (err) {
          results.push({ target: 'GOOGLE_DRIVE', ok: false, message: err instanceof Error ? err.message : String(err) });
        }
      }
      this.status.lastRunAt = new Date(startedMs).toISOString();
      this.status.lastFileName = name;
      this.status.lastBytes = data.length;
      this.status.lastResults = results;
      if (results.length && results.every((r) => r.ok)) this.status.lastSuccessAt = this.status.lastRunAt;
      for (const r of results) this.log(`${r.target}: ${r.ok ? 'berhasil' : 'GAGAL'} — ${r.message}`);
    } catch (err) {
      this.status.lastRunAt = new Date(startedMs).toISOString();
      this.status.lastResults = [{ target: this.copyDir ? 'COPY_DIR' : 'GOOGLE_DRIVE', ok: false, message: err instanceof Error ? err.message : String(err) }];
    } finally {
      this.status.running = false;
      this.refreshNext();
      try {
        const { running: _r, nextRunAt: _n, configured: _c, targets: _t, configProblems: _p, hourWita: _h, keep: _k, ...history } = this.status;
        fs.mkdirSync(path.dirname(this.opts.statusFile), { recursive: true });
        fs.writeFileSync(this.opts.statusFile, JSON.stringify(history, null, 2));
      } catch {
        // riwayat status tidak wajib
      }
    }
    return this.status;
  }
}
