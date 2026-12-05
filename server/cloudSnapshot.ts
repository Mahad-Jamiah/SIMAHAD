/**
 * Penyimpanan permanen seluruh data SIMA'HAD di Cloud Firestore.
 *
 * Server Cloud Run (deploy Google AI Studio) tidak memiliki disk permanen: berkas
 * data/simahad-store.json hilang setiap kali deploy ulang atau server dinyalakan ulang.
 * Modul ini menyimpan salinan lengkap data (akun, kata sandi ter-hash, mahasantri,
 * gambar, dan seluruh fitur) ke Firestore, lalu membacanya kembali saat server menyala.
 *
 * Kredensial server (dicoba berurutan; aturan keamanan Firestore tidak berlaku bagi
 * akun layanan, dan koleksi ini tetap tertutup bagi browser karena aturan default-deny):
 *   1. FIRESTORE_EMULATOR_HOST           — pengujian lokal.
 *   2. FIREBASE_SERVICE_ACCOUNT          — JSON kunci akun layanan (teks JSON atau base64),
 *                                           dipasang sebagai Secret; untuk hosting di luar Google Cloud.
 *   3. Server metadata Cloud Run         — otomatis pada deploy AI Studio/Cloud Run.
 * Bila tidak ada yang berhasil, server tetap berjalan dengan penyimpanan berkas lokal
 * dan Super Admin melihat peringatan di menu Pengaturan.
 *
 * Format: data dikompresi gzip, dikodekan base64, dibagi beberapa dokumen "chunk"
 * (batas dokumen Firestore 1 MiB), lalu dokumen "pointer" menunjuk generasi terbaru.
 * Pointer ditulis setelah semua chunk tersimpan, sehingga kegagalan di tengah jalan
 * tidak pernah merusak salinan sebelumnya.
 */
import crypto from 'node:crypto';
import zlib from 'node:zlib';

export const SNAPSHOT_COLLECTION = 'simahadServerStore';
const POINTER_DOC = 'pointer';
const CHUNK_CHARS = 800_000;

export type CloudCredentialSource = 'EMULATOR' | 'SERVICE_ACCOUNT' | 'CLOUD_RUN';

export interface CloudSnapshotStatus {
  mode: 'CLOUD' | 'LOCAL_ONLY';
  credentialSource: CloudCredentialSource | null;
  /** Data saat server menyala berasal dari cloud. */
  restoredFromCloud: boolean;
  restoredSavedAt: string | null;
  lastSavedAt: string | null;
  lastSavedBytes: number | null;
  pendingSave: boolean;
  lastError: string | null;
  lastErrorAt: string | null;
  reason: string | null;
  /** Terakhir kali terdeteksi server lain menulis salinan cloud (instance ganda). */
  conflictDetectedAt: string | null;
}

interface PointerInfo {
  generation: string;
  chunkCount: number;
  sha256: string;
  savedAt: string;
  bytes: number;
}

interface CloudTarget {
  projectId: string;
  databaseId: string;
}

// ---------------------------------------------------------------------------
// Kredensial
// ---------------------------------------------------------------------------
interface ServiceAccountKey {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

function parseServiceAccount(raw: string | undefined): ServiceAccountKey | null {
  if (!raw || !raw.trim()) return null;
  const text = raw.trim().startsWith('{') ? raw.trim() : Buffer.from(raw.trim(), 'base64').toString('utf-8');
  try {
    const parsed = JSON.parse(text) as Partial<ServiceAccountKey>;
    if (typeof parsed.client_email === 'string' && typeof parsed.private_key === 'string') {
      return { client_email: parsed.client_email, private_key: parsed.private_key, token_uri: parsed.token_uri };
    }
  } catch {
    // dilaporkan sebagai kredensial tidak valid
  }
  return null;
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

class TokenProvider {
  source: CloudCredentialSource | null = null;
  private cached: { token: string; expiresAt: number } | null = null;
  private readonly serviceAccount: ServiceAccountKey | null;
  readonly configError: string | null;

  constructor(env: NodeJS.ProcessEnv) {
    this.serviceAccount = parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT);
    this.configError =
      env.FIREBASE_SERVICE_ACCOUNT && !this.serviceAccount
        ? 'FIREBASE_SERVICE_ACCOUNT terpasang tetapi isinya bukan JSON kunci akun layanan yang valid.'
        : null;
    if (env.FIRESTORE_EMULATOR_HOST) this.source = 'EMULATOR';
    else if (this.serviceAccount) this.source = 'SERVICE_ACCOUNT';
    else if (env.K_SERVICE || env.CLOUD_SNAPSHOT_USE_METADATA === '1') this.source = 'CLOUD_RUN';
  }

  async getToken(): Promise<string> {
    if (this.source === 'EMULATOR') return 'owner';
    if (this.cached && Date.now() < this.cached.expiresAt - 60_000) return this.cached.token;
    if (this.source === 'SERVICE_ACCOUNT' && this.serviceAccount) {
      const sa = this.serviceAccount;
      const now = Math.floor(Date.now() / 1000);
      const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
      const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
      const claims = base64Url(
        JSON.stringify({
          iss: sa.client_email,
          scope: 'https://www.googleapis.com/auth/datastore',
          aud: tokenUri,
          iat: now,
          exp: now + 3600,
        })
      );
      const signer = crypto.createSign('RSA-SHA256');
      signer.update(`${header}.${claims}`);
      const assertion = `${header}.${claims}.${base64Url(signer.sign(sa.private_key))}`;
      const res = await fetchWithTimeout(
        tokenUri,
        {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
        },
        8000
      );
      if (!res.ok) throw new Error(`Token akun layanan ditolak Google (HTTP ${res.status}).`);
      const json = (await res.json()) as { access_token: string; expires_in: number };
      this.cached = { token: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
      return json.access_token;
    }
    if (this.source === 'CLOUD_RUN') {
      const res = await fetchWithTimeout(
        'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
        { headers: { 'Metadata-Flavor': 'Google' } },
        3000
      );
      if (!res.ok) throw new Error(`Server metadata Cloud Run menolak permintaan token (HTTP ${res.status}).`);
      const json = (await res.json()) as { access_token: string; expires_in: number };
      this.cached = { token: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
      return json.access_token;
    }
    throw new Error('Tidak ada kredensial server untuk Firestore.');
  }
}

// ---------------------------------------------------------------------------
// Firestore REST
// ---------------------------------------------------------------------------
class FirestoreRest {
  private readonly base: string;
  private readonly tokens: TokenProvider;
  constructor(target: CloudTarget, tokens: TokenProvider, env: NodeJS.ProcessEnv) {
    this.tokens = tokens;
    const host = env.FIRESTORE_EMULATOR_HOST ? `http://${env.FIRESTORE_EMULATOR_HOST}` : 'https://firestore.googleapis.com';
    this.base = `${host}/v1/projects/${encodeURIComponent(target.projectId)}/databases/${encodeURIComponent(target.databaseId || '(default)')}/documents/${SNAPSHOT_COLLECTION}`;
  }

  private async request(docId: string, init: RequestInit): Promise<Response> {
    const token = await this.tokens.getToken();
    return fetchWithTimeout(
      `${this.base}/${encodeURIComponent(docId)}`,
      { ...init, headers: { ...(init.headers ?? {}), authorization: `Bearer ${token}`, 'content-type': 'application/json' } },
      20_000
    );
  }

  async get(docId: string): Promise<Record<string, { stringValue?: string; integerValue?: string }> | null> {
    const res = await this.request(docId, { method: 'GET' });
    if (res.status === 404) return null;
    if (!res.ok) throw new FirestoreHttpError(res.status, await res.text().catch(() => ''));
    const json = (await res.json()) as { fields?: Record<string, { stringValue?: string; integerValue?: string }> };
    return json.fields ?? {};
  }

  async put(docId: string, fields: Record<string, string | number>): Promise<void> {
    const body = {
      fields: Object.fromEntries(
        Object.entries(fields).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }])
      ),
    };
    const res = await this.request(docId, { method: 'PATCH', body: JSON.stringify(body) });
    if (!res.ok) throw new FirestoreHttpError(res.status, await res.text().catch(() => ''));
  }

  async remove(docId: string): Promise<void> {
    const res = await this.request(docId, { method: 'DELETE' });
    if (!res.ok && res.status !== 404) throw new FirestoreHttpError(res.status, await res.text().catch(() => ''));
  }
}

class FirestoreHttpError extends Error {
  readonly status: number;
  constructor(status: number, body: string) {
    super(
      status === 403 || status === 401
        ? `Akun layanan server tidak memiliki izin ke Firestore (HTTP ${status}).`
        : `Firestore menjawab HTTP ${status}${body ? `: ${body.slice(0, 160)}` : ''}`
    );
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Encode / decode
// ---------------------------------------------------------------------------
export function encodeSnapshot(payload: unknown): { chunks: string[]; sha256: string; bytes: number } {
  const json = JSON.stringify(payload);
  const packed = zlib.gzipSync(Buffer.from(json, 'utf-8'), { level: 6 }).toString('base64');
  const chunks: string[] = [];
  for (let i = 0; i < packed.length; i += CHUNK_CHARS) chunks.push(packed.slice(i, i + CHUNK_CHARS));
  return { chunks, sha256: crypto.createHash('sha256').update(packed).digest('hex'), bytes: json.length };
}

export function decodeSnapshot<T>(chunks: string[], sha256: string): T {
  const packed = chunks.join('');
  const actual = crypto.createHash('sha256').update(packed).digest('hex');
  if (actual !== sha256) throw new Error('Salinan data di cloud rusak (checksum tidak cocok).');
  return JSON.parse(zlib.gunzipSync(Buffer.from(packed, 'base64')).toString('utf-8')) as T;
}

// ---------------------------------------------------------------------------
// Layanan
// ---------------------------------------------------------------------------
export interface CloudSnapshotServiceOptions {
  target: CloudTarget;
  env?: NodeJS.ProcessEnv;
  /** Jeda pengumpulan perubahan sebelum disimpan (ms). */
  debounceMs?: number;
  log?: (msg: string) => void;
}

export class CloudSnapshotService {
  private readonly tokens: TokenProvider;
  private readonly db: FirestoreRest | null;
  private readonly debounceMs: number;
  private readonly log: (msg: string) => void;
  private pointer: PointerInfo | null = null;
  /** Hanya true bila isi cloud sudah dibaca dengan pasti saat server menyala. */
  private ready = false;
  private timer: NodeJS.Timeout | null = null;
  private inFlight: Promise<void> | null = null;
  private dirty = false;
  private getPayload: (() => unknown) | null = null;
  readonly status: CloudSnapshotStatus;

  constructor(opts: CloudSnapshotServiceOptions) {
    const env = opts.env ?? process.env;
    this.tokens = new TokenProvider(env);
    this.debounceMs = opts.debounceMs ?? 4000;
    this.log = opts.log ?? ((m) => console.log(`[SIMA’HAD Cloud Store] ${m}`));
    const disabled = env.CLOUD_SNAPSHOT_DISABLED === '1';
    this.db = !disabled && this.tokens.source ? new FirestoreRest(opts.target, this.tokens, env) : null;
    this.status = {
      mode: 'LOCAL_ONLY',
      credentialSource: this.db ? this.tokens.source : null,
      restoredFromCloud: false,
      restoredSavedAt: null,
      lastSavedAt: null,
      lastSavedBytes: null,
      pendingSave: false,
      lastError: this.tokens.configError,
      lastErrorAt: this.tokens.configError ? new Date().toISOString() : null,
      conflictDetectedAt: null,
      reason: disabled
        ? 'Penyimpanan cloud dimatikan (CLOUD_SNAPSHOT_DISABLED=1).'
        : this.db
          ? null
          : 'Server ini tidak memiliki kredensial Firestore (bukan Cloud Run dan FIREBASE_SERVICE_ACCOUNT belum dipasang).',
    };
  }

  private recordError(err: unknown): void {
    this.status.lastError = err instanceof Error ? err.message : String(err);
    this.status.lastErrorAt = new Date().toISOString();
    this.log(`Gagal: ${this.status.lastError}`);
  }

  /**
   * Dibaca sekali saat server menyala, sebelum data dipakai.
   * Mengembalikan payload cloud (bila ada). Bila cloud tidak dapat dibaca dengan pasti,
   * penyimpanan ke cloud dinonaktifkan agar data lama di cloud tidak tertimpa.
   */
  async loadAtBoot<T>(): Promise<{ payload: T; savedAt: string } | null> {
    if (!this.db) return null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const fields = await this.db.get(POINTER_DOC);
        this.ready = true;
        this.status.mode = 'CLOUD';
        this.status.reason = null;
        if (!fields) {
          this.log('Belum ada salinan data di cloud; salinan pertama akan dibuat otomatis.');
          return null;
        }
        const pointer: PointerInfo = {
          generation: fields.generation?.stringValue ?? '',
          chunkCount: Number(fields.chunkCount?.integerValue ?? 0),
          sha256: fields.sha256?.stringValue ?? '',
          savedAt: fields.savedAt?.stringValue ?? '',
          bytes: Number(fields.bytes?.integerValue ?? 0),
        };
        const chunks: string[] = [];
        for (let i = 0; i < pointer.chunkCount; i++) {
          const chunk = await this.db.get(`${pointer.generation}_${i}`);
          if (!chunk?.data?.stringValue) throw new Error(`Bagian ${i + 1} salinan data di cloud tidak ditemukan.`);
          chunks.push(chunk.data.stringValue);
        }
        const payload = decodeSnapshot<T>(chunks, pointer.sha256);
        this.pointer = pointer;
        this.status.restoredFromCloud = true;
        this.status.restoredSavedAt = pointer.savedAt;
        this.status.lastSavedAt = pointer.savedAt;
        this.status.lastSavedBytes = pointer.bytes;
        this.log(`Data dipulihkan dari cloud (disimpan ${pointer.savedAt}).`);
        return { payload, savedAt: pointer.savedAt };
      } catch (err) {
        this.ready = false;
        this.recordError(err);
        const permanent = err instanceof FirestoreHttpError && (err.status === 401 || err.status === 403 || err.status === 404);
        if (permanent || attempt === 3) break;
        await new Promise((r) => setTimeout(r, attempt * 1500));
      }
    }
    this.status.mode = 'LOCAL_ONLY';
    this.status.reason =
      'Server tidak dapat membaca salinan data di cloud saat menyala. Penyimpanan ke cloud dihentikan sementara agar data lama di cloud tidak tertimpa.';
    return null;
  }

  /** Sumber data yang akan disimpan; dipanggil saat penyimpanan berjalan. */
  attach(getPayload: () => unknown): void {
    this.getPayload = getPayload;
  }

  get enabled(): boolean {
    return Boolean(this.db && this.ready);
  }

  /** Jadwalkan penyimpanan (dikumpulkan beberapa detik agar hemat kuota). */
  schedule(): void {
    if (!this.enabled) return;
    this.dirty = true;
    this.status.pendingSave = true;
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.debounceMs);
  }

  /** Simpan perubahan yang tertunda sekarang dan tunggu sampai selesai. */
  async flush(): Promise<boolean> {
    if (!this.enabled || !this.getPayload) return false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    while (this.inFlight) await this.inFlight;
    if (!this.dirty) {
      this.status.pendingSave = false;
      return true;
    }
    this.dirty = false;
    const run = this.writeSnapshot(this.getPayload());
    this.inFlight = run.then(() => undefined);
    const ok = await run;
    this.inFlight = null;
    if (!ok) {
      // Coba lagi nanti tanpa menghentikan server.
      this.dirty = true;
      this.status.pendingSave = true;
      if (!this.timer) {
        this.timer = setTimeout(() => {
          this.timer = null;
          void this.flush();
        }, 30_000);
      }
      return false;
    }
    if (this.dirty) return this.flush();
    this.status.pendingSave = false;
    return true;
  }

  /** Paksa penyimpanan penuh (tombol "Simpan ke cloud sekarang"). */
  async saveNow(): Promise<boolean> {
    if (!this.enabled) return false;
    this.dirty = true;
    return this.flush();
  }

  private async writeSnapshot(payload: unknown): Promise<boolean> {
    const db = this.db!;
    try {
      const { chunks, sha256, bytes } = encodeSnapshot(payload);
      if (this.pointer && this.pointer.sha256 === sha256) return true;
      // Deteksi server lain (beberapa instance Cloud Run) yang menulis salinan berbeda.
      const live = await db.get(POINTER_DOC);
      const liveGeneration = live?.generation?.stringValue ?? null;
      if (liveGeneration && liveGeneration !== (this.pointer?.generation ?? null)) {
        this.status.conflictDetectedAt = new Date().toISOString();
        this.log('Peringatan: salinan di cloud ditulis oleh server lain. Atur Cloud Run agar hanya berjalan 1 instance.');
      }
      const savedAt = new Date().toISOString();
      const generation = `g${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
      for (let i = 0; i < chunks.length; i++) {
        await db.put(`${generation}_${i}`, { data: chunks[i] });
      }
      const next: PointerInfo = { generation, chunkCount: chunks.length, sha256, savedAt, bytes };
      await db.put(POINTER_DOC, { ...next });
      const previous = this.pointer;
      this.pointer = next;
      this.status.lastSavedAt = savedAt;
      this.status.lastSavedBytes = bytes;
      this.status.lastError = null;
      this.status.lastErrorAt = null;
      if (previous) {
        for (let i = 0; i < previous.chunkCount; i++) {
          await db.remove(`${previous.generation}_${i}`).catch(() => undefined);
        }
      }
      return true;
    } catch (err) {
      this.recordError(err);
      return false;
    }
  }
}
