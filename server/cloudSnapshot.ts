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
 * Format "part-v4" (hemat kuota): data dipecah menjadi entri kecil (satu per rekaman) lalu
 * dikelompokkan ke partisi — presensi, notifikasi, mutaba'ah, dll. per HARI; data bertanggal
 * lain per bulan; sisanya per koleksi. Setiap perubahan hanya menulis catatan perubahan kecil
 * (d_*). Sesekali catatan itu dipadatkan dengan menulis ulang HANYA partisi yang berubah,
 * sehingga data hari-hari lama tidak pernah ditulis ulang walau data terus bertambah.
 * Gambar disimpan terpisah sekali saja (x_*). Dokumen "pointer" ditulis paling akhir, sehingga
 * kegagalan di tengah jalan tidak pernah merusak salinan sebelumnya. Format lama (v2, v3)
 * tetap dapat dibaca dan dimigrasikan otomatis.
 */
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {
  BLOB_PART_CHARS,
  blobParts,
  collectBlobRefs,
  flattenPayload,
  hashValue,
  partitionOf,
  restoreBlobs,
  unflattenEntries,
  type SeqState,
} from './snapshotEntries.ts';

export const SNAPSHOT_COLLECTION = 'simahadServerStore';
const POINTER_DOC = 'pointer';
const CHUNK_CHARS = 800_000;

export type CloudCredentialSource = 'EMULATOR' | 'SERVICE_ACCOUNT' | 'CLOUD_RUN';

export interface CloudSnapshotStatus {
  /** UNAVAILABLE: ada kredensial tetapi data cloud belum terbaca; server menolak perubahan. */
  mode: 'CLOUD' | 'LOCAL_ONLY' | 'UNAVAILABLE';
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
  /** Kuota harian Firestore habis; penyimpanan dilanjutkan setelah waktu ini. */
  quotaPausedUntil: string | null;
  /** Perkiraan pemakaian kuota oleh penyimpanan ini sejak reset harian terakhir. */
  usage: { since: string; readUnits: number; writeUnits: number; resetsAt: string };
}


interface CloudTarget {
  projectId: string;
  databaseId: string;
}

// ---------------------------------------------------------------------------
// Kredensial
// ---------------------------------------------------------------------------
export interface ServiceAccountKey {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export function parseServiceAccount(raw: string | undefined): ServiceAccountKey | null {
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

export async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Token akses OAuth untuk akun layanan (JWT RS256) dengan cakupan tertentu. */
export async function fetchServiceAccountToken(sa: ServiceAccountKey, scope: string): Promise<{ token: string; expiresAt: number }> {
  const now = Math.floor(Date.now() / 1000);
  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64Url(JSON.stringify({ iss: sa.client_email, scope, aud: tokenUri, iat: now, exp: now + 3600 }));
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
  return { token: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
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
      const t = await fetchServiceAccountToken(this.serviceAccount, 'https://www.googleapis.com/auth/datastore');
      this.cached = { token: t.token, expiresAt: t.expiresAt };
      return t.token;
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
  private readonly onUsage: (kind: 'read' | 'write', units: number) => void;
  constructor(
    target: CloudTarget,
    tokens: TokenProvider,
    env: NodeJS.ProcessEnv,
    onUsage: (kind: 'read' | 'write', units: number) => void = () => undefined
  ) {
    this.tokens = tokens;
    this.onUsage = onUsage;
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
    const text = await res.text();
    this.onUsage('read', Math.max(1, Math.ceil(text.length / 4096)));
    const json = JSON.parse(text) as { fields?: Record<string, { stringValue?: string; integerValue?: string }> };
    return json.fields ?? {};
  }

  async put(docId: string, fields: Record<string, string | number>): Promise<void> {
    const body = {
      fields: Object.fromEntries(
        Object.entries(fields).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }])
      ),
    };
    const payload = JSON.stringify(body);
    const res = await this.request(docId, { method: 'PATCH', body: payload });
    if (!res.ok) throw new FirestoreHttpError(res.status, await res.text().catch(() => ''));
    this.onUsage('write', Math.max(1, Math.ceil(payload.length / 1024)));
  }

  async remove(docId: string): Promise<void> {
    const res = await this.request(docId, { method: 'DELETE' });
    if (!res.ok && res.status !== 404) throw new FirestoreHttpError(res.status, await res.text().catch(() => ''));
    this.onUsage('write', 1);
  }
}

function summarizeFirestoreErrorBody(body: string): string {
  const trimmed = (body || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed) as { error?: { message?: string; status?: string } | string };
    if (typeof parsed?.error === 'string') return parsed.error.slice(0, 160);
    if (parsed?.error && typeof parsed.error === 'object') {
      const msg = [parsed.error.status, parsed.error.message].filter(Boolean).join(': ');
      if (msg) return msg.slice(0, 160);
    }
  } catch {
    // not JSON
  }
  return trimmed.replace(/\s+/g, ' ').slice(0, 160);
}

class FirestoreHttpError extends Error {
  readonly status: number;
  constructor(status: number, body: string) {
    const summary = summarizeFirestoreErrorBody(body);
    super(
      status === 403 || status === 401
        ? `Akun layanan server tidak memiliki izin ke Firestore (HTTP ${status}).`
        : status === 429
          ? 'Kuota harian Firestore habis (HTTP 429). Kuota pulih setiap tengah malam waktu Pasifik (sekitar pukul 15.00–16.00 WITA).'
          : `Firestore menjawab HTTP ${status}${summary ? `: ${summary}` : ''}`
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
  if (!sha256 || !actual.startsWith(sha256)) throw new Error('Salinan data di cloud rusak (checksum tidak cocok).');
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
  /** Untuk pengujian: waktu sekarang. */
  now?: () => number;
}

/** Format v4: data dipecah per partisi (per hari/bulan/koleksi) + catatan perubahan kecil. */
interface PointerV4 {
  format: 'part-v4';
  /** Generasi daftar partisi (manifest); juga awalan catatan perubahan. */
  mGen: string;
  mChunks: number;
  mSha: string;
  deltaSeq: number;
  deltaBytes: number;
  /** Ukuran data dasar terkompresi (seluruh partisi). */
  baseBytes: number;
  savedAt: string;
}

/** Satu partisi di cloud: generasi dokumennya, jumlah bagian, checksum, ukuran. */
interface PartInfo {
  g: string;
  c: number;
  h: string;
  b: number;
}

const MAX_DELTAS = 150;
const MIN_COMPACT_BYTES = 200_000;
const MAX_DELTA_BYTES = 300_000;
const PARALLEL = 12;

/** Jalankan fn untuk setiap item dengan paralel terbatas (urutan hasil dipertahankan). */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

function newGen(nowMs: number): string {
  return `g${nowMs.toString(36)}${crypto.randomBytes(3).toString('hex')}`;
}

function packJson(value: unknown): string {
  return zlib.gzipSync(Buffer.from(JSON.stringify(value), 'utf-8'), { level: 6 }).toString('base64');
}

function unpackJson<T>(packed: string): T {
  return JSON.parse(zlib.gunzipSync(Buffer.from(packed, 'base64')).toString('utf-8')) as T;
}

/** Tengah malam Waktu Pasifik berikutnya (kuota harian Firestore direset saat itu). */
export function nextQuotaResetMs(nowMs: number): number {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const [hRaw, m, sec] = fmt.format(new Date(nowMs)).split(':').map(Number);
  const h = hRaw % 24; // beberapa mesin menulis tengah malam sebagai "24"
  const elapsed = ((h * 60 + m) * 60 + sec) * 1000;
  return nowMs - elapsed + 24 * 3600 * 1000 + 5 * 60 * 1000;
}

export class CloudSnapshotService {
  private readonly tokens: TokenProvider;
  private readonly db: FirestoreRest | null;
  private readonly debounceMs: number;
  private readonly log: (msg: string) => void;
  private readonly now: () => number;
  private pointer: PointerV4 | null = null;
  /** Dokumen format lama (v2/v3) yang dihapus setelah salinan v4 pertama tersimpan. */
  private legacy: string[] | null = null;
  /** Daftar partisi di cloud (sesuai pointer). */
  private manifest = new Map<string, PartInfo>();
  /** Isi data dasar (partisi) di cloud: hash dan partisi setiap entri. */
  private baseHashes = new Map<string, string>();
  private basePart = new Map<string, string>();
  private savedHashes = new Map<string, string>();
  private seqs: SeqState = new Map();
  /** id gambar di cloud → jumlah bagiannya. */
  private knownBlobs = new Map<string, number>();
  /** Hanya true bila isi cloud sudah dibaca dengan pasti saat server menyala. */
  private ready = false;
  private timer: NodeJS.Timeout | null = null;
  private inFlight: Promise<boolean> | null = null;
  private dirty = false;
  private getPayload: (() => Record<string, unknown>) | null = null;
  readonly status: CloudSnapshotStatus;

  constructor(opts: CloudSnapshotServiceOptions) {
    const env = opts.env ?? process.env;
    this.tokens = new TokenProvider(env);
    this.debounceMs = opts.debounceMs ?? 8000;
    this.log = opts.log ?? ((m) => console.log(`[SIMA’HAD Cloud Store] ${m}`));
    this.now = opts.now ?? Date.now;
    const disabled = env.CLOUD_SNAPSHOT_DISABLED === '1';
    this.db = !disabled && this.tokens.source ? new FirestoreRest(opts.target, this.tokens, env, (kind, units) => this.countUsage(kind, units)) : null;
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
      reason: disabled
        ? 'Penyimpanan cloud dimatikan (CLOUD_SNAPSHOT_DISABLED=1).'
        : this.db
          ? null
          : 'Server ini tidak memiliki kredensial Firestore (bukan Cloud Run dan FIREBASE_SERVICE_ACCOUNT belum dipasang).',
      conflictDetectedAt: null,
      quotaPausedUntil: null,
      usage: { since: new Date(this.now()).toISOString(), readUnits: 0, writeUnits: 0, resetsAt: new Date(nextQuotaResetMs(this.now())).toISOString() },
    };
  }

  private countUsage(kind: 'read' | 'write', units: number): void {
    if (this.now() >= Date.parse(this.status.usage.resetsAt)) {
      this.status.usage = { since: new Date(this.now()).toISOString(), readUnits: 0, writeUnits: 0, resetsAt: new Date(nextQuotaResetMs(this.now())).toISOString() };
    }
    if (kind === 'read') this.status.usage.readUnits += units;
    else this.status.usage.writeUnits += units;
  }

  private recordError(err: unknown): void {
    this.status.lastError = err instanceof Error ? err.message : String(err);
    this.status.lastErrorAt = new Date(this.now()).toISOString();
    if (err instanceof FirestoreHttpError && err.status === 429) {
      this.status.quotaPausedUntil = new Date(nextQuotaResetMs(this.now())).toISOString();
    }
    this.log(`Gagal: ${this.status.lastError}`);
  }

  private quotaPaused(): boolean {
    if (!this.status.quotaPausedUntil) return false;
    if (this.now() >= Date.parse(this.status.quotaPausedUntil)) {
      this.status.quotaPausedUntil = null;
      return false;
    }
    return true;
  }

  /**
   * Dibaca saat server menyala, sebelum data dipakai. Mengembalikan payload cloud (bila ada).
   * Bila cloud tidak dapat dibaca dengan pasti, mode menjadi UNAVAILABLE (server menolak
   * perubahan dan mencoba lagi) atau LOCAL_ONLY (tanpa izin), dan cloud tidak pernah ditimpa.
   */
  async loadAtBoot<T>(): Promise<{ payload: T; savedAt: string } | null> {
    if (!this.db) return null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const result = await this.readAll<T>();
        this.ready = true;
        this.status.mode = 'CLOUD';
        this.status.reason = null;
        if (!result) {
          this.log('Belum ada salinan data di cloud; salinan pertama akan dibuat otomatis.');
          return null;
        }
        this.status.restoredFromCloud = true;
        this.status.restoredSavedAt = result.savedAt;
        this.status.lastSavedAt = result.savedAt;
        this.log(`Data dipulihkan dari cloud (disimpan ${result.savedAt}).`);
        return result;
      } catch (err) {
        this.ready = false;
        this.recordError(err);
        const status = err instanceof FirestoreHttpError ? err.status : 0;
        if (status === 401 || status === 403) {
          this.status.mode = 'LOCAL_ONLY';
          this.status.reason = 'Akun layanan server tidak memiliki izin ke Firestore.';
          return null;
        }
        if (status === 429 || attempt === 3) break;
        await new Promise((r) => setTimeout(r, attempt * 1500));
      }
    }
    this.status.mode = 'UNAVAILABLE';
    this.status.reason = this.quotaPaused()
      ? 'Kuota harian Firestore habis sehingga data belum bisa dibaca. Perubahan data ditolak sementara agar data di cloud tidak tertimpa; server mencoba lagi otomatis setelah kuota pulih.'
      : 'Data di cloud belum bisa dibaca. Perubahan data ditolak sementara agar data di cloud tidak tertimpa; server mencoba lagi otomatis.';
    return null;
  }

  /** Coba lagi membaca cloud saat mode UNAVAILABLE. */
  async retryBoot<T>(force = false): Promise<{ payload: T; savedAt: string } | null | 'FAILED'> {
    if (!this.db || this.status.mode !== 'UNAVAILABLE') return 'FAILED';
    if (!force && this.quotaPaused()) return 'FAILED';
    try {
      const result = await this.readAll<T>();
      this.status.quotaPausedUntil = null;
      this.ready = true;
      this.status.mode = 'CLOUD';
      this.status.reason = null;
      if (result) {
        this.status.restoredFromCloud = true;
        this.status.restoredSavedAt = result.savedAt;
        this.status.lastSavedAt = result.savedAt;
        this.log(`Data dipulihkan dari cloud (disimpan ${result.savedAt}).`);
      }
      if (this.getPayload && (this.legacy || !result)) this.schedule();
      return result;
    } catch (err) {
      this.recordError(err);
      return 'FAILED';
    }
  }

  /** Waktu tunggu sebelum retryBoot berikutnya (ms). */
  retryDelayMs(): number {
    if (this.status.quotaPausedUntil) return Math.max(60_000, Date.parse(this.status.quotaPausedUntil) - this.now());
    return 5 * 60_000;
  }

  private async readChunks(prefix: string, count: number, label: string): Promise<string[]> {
    const db = this.db!;
    return mapLimit(Array.from({ length: count }, (_, i) => i), PARALLEL, async (i) => {
      const chunk = await db.get(`${prefix}_${i}`);
      if (!chunk?.data?.stringValue) throw new Error(`Bagian ${i + 1} ${label} di cloud tidak ditemukan.`);
      return chunk.data.stringValue;
    });
  }

  private async readAll<T>(): Promise<{ payload: T; savedAt: string } | null> {
    const db = this.db!;
    const fields = await db.get(POINTER_DOC);
    if (!fields) return null;
    const str = (k: string) => fields[k]?.stringValue ?? '';
    const int = (k: string) => Number(fields[k]?.integerValue ?? 0);
    const format = str('format');

    let entries: Map<string, unknown>;
    let pointer: PointerV4 | null = null;
    let manifest = new Map<string, PartInfo>();
    let legacy: string[] | null = null;
    let base = new Map<string, unknown>();
    let savedAt = str('savedAt');

    if (format === 'part-v4') {
      pointer = {
        format: 'part-v4',
        mGen: str('mGen'),
        mChunks: int('mChunks'),
        mSha: str('mSha'),
        deltaSeq: int('deltaSeq'),
        deltaBytes: int('deltaBytes'),
        baseBytes: int('baseBytes'),
        savedAt,
      };
      const mParts = await this.readChunks(`m_${pointer.mGen}`, pointer.mChunks, 'daftar partisi');
      manifest = new Map(Object.entries(decodeSnapshot<Record<string, PartInfo>>(mParts, pointer.mSha)));
      const parts = await mapLimit([...manifest], PARALLEL, async ([pid, info]) => {
        const chunks = await this.readChunks(`p_${info.g}`, info.c, `partisi ${pid}`);
        return decodeSnapshot<Record<string, unknown>>(chunks, info.h);
      });
      for (const obj of parts) for (const [k, v] of Object.entries(obj)) base.set(k, v);
      entries = new Map(base);
      const deltas = await mapLimit(Array.from({ length: pointer.deltaSeq }, (_, i) => i + 1), PARALLEL, async (seq) => {
        const doc = await db.get(`d_${pointer!.mGen}_${seq}`);
        if (!doc?.data?.stringValue) throw new Error(`Catatan perubahan ke-${seq} di cloud tidak ditemukan.`);
        return unpackJson<{ u: Record<string, unknown>; r: string[] }>(doc.data.stringValue);
      });
      for (const delta of deltas) {
        for (const [k, v] of Object.entries(delta.u)) entries.set(k, v);
        for (const k of delta.r) entries.delete(k);
      }
    } else if (format === 'delta-v3') {
      // Format v3: satu data dasar utuh + catatan perubahan.
      const baseGen = str('baseGen');
      const baseChunks = int('baseChunks');
      const deltaSeq = int('deltaSeq');
      const chunks = await this.readChunks(`b_${baseGen}`, baseChunks, 'data dasar');
      entries = new Map(Object.entries(decodeSnapshot<Record<string, unknown>>(chunks, str('baseSha'))));
      for (let seq = 1; seq <= deltaSeq; seq++) {
        const doc = await db.get(`d_${baseGen}_${seq}`);
        if (!doc?.data?.stringValue) throw new Error(`Catatan perubahan ke-${seq} di cloud tidak ditemukan.`);
        const delta = unpackJson<{ u: Record<string, unknown>; r: string[] }>(doc.data.stringValue);
        for (const [k, v] of Object.entries(delta.u)) entries.set(k, v);
        for (const k of delta.r) entries.delete(k);
      }
      legacy = [
        ...Array.from({ length: baseChunks }, (_, i) => `b_${baseGen}_${i}`),
        ...Array.from({ length: deltaSeq }, (_, i) => `d_${baseGen}_${i + 1}`),
      ];
    } else {
      // Format v2: satu salinan utuh terkompresi.
      const generation = str('generation');
      const chunkCount = int('chunkCount');
      const chunks = await this.readChunks(generation, chunkCount, 'salinan data');
      const payload = decodeSnapshot<T>(chunks, str('sha256'));
      this.legacy = Array.from({ length: chunkCount }, (_, i) => `${generation}_${i}`);
      this.pointer = null;
      this.manifest = new Map();
      this.baseHashes = new Map();
      this.basePart = new Map();
      this.savedHashes = new Map();
      this.seqs = new Map();
      this.knownBlobs = new Map();
      return { payload, savedAt };
    }

    const { payload: marked, seqs } = unflattenEntries(entries);
    const refs = collectBlobRefs(marked);
    const blobData = new Map<string, string>();
    await mapLimit([...refs], PARALLEL, async ([id, parts]) => {
      const data = await this.readChunks(`x_${id}`, parts, `gambar ${id.slice(0, 8)}`);
      blobData.set(id, data.join(''));
    });
    const payload = restoreBlobs(marked, blobData) as T;

    this.pointer = pointer;
    this.manifest = manifest;
    this.legacy = legacy;
    this.baseHashes = new Map([...base].map(([k, v]) => [k, hashValue(v)]));
    this.basePart = new Map([...base].map(([k, v]) => [k, partitionOf(k, v)]));
    this.savedHashes = new Map([...entries].map(([k, v]) => [k, hashValue(v)]));
    this.seqs = seqs;
    this.knownBlobs = new Map(refs);
    this.status.lastSavedBytes = pointer ? pointer.baseBytes + pointer.deltaBytes : null;
    return { payload, savedAt };
  }

  /** Sumber data yang akan disimpan; dipanggil saat penyimpanan berjalan. */
  attach(getPayload: () => Record<string, unknown>): void {
    this.getPayload = getPayload;
    if (this.enabled && this.legacy) this.schedule();
  }

  get enabled(): boolean {
    return Boolean(this.db && this.ready);
  }

  /**
   * Catatan kecil terpisah dari salinan data (mis. status Mode Pemeliharaan) yang dibaca semua
   * salinan server. Mengembalikan isi teks, null bila belum ada, atau undefined bila cloud tidak tersedia.
   */
  async readFlag(docId: string): Promise<string | null | undefined> {
    if (!this.db || this.quotaPaused()) return undefined;
    try {
      const fields = await this.db.get(`flag_${docId}`);
      if (!fields) return null;
      return fields.value?.stringValue ?? null;
    } catch {
      return undefined;
    }
  }

  async writeFlag(docId: string, value: string): Promise<boolean> {
    if (!this.db || this.quotaPaused()) return false;
    try {
      await this.db.put(`flag_${docId}`, { value });
      return true;
    } catch (err) {
      this.recordError(err);
      return false;
    }
  }

  /** Server menolak perubahan karena data cloud belum terbaca. */
  get blocksWrites(): boolean {
    return this.status.mode === 'UNAVAILABLE';
  }

  /** Jadwalkan penyimpanan (perubahan dikumpulkan beberapa detik agar hemat kuota). */
  schedule(): void {
    if (!this.enabled) return;
    this.dirty = true;
    this.status.pendingSave = true;
    if (this.timer) return;
    const wait = this.quotaPaused() ? Date.parse(this.status.quotaPausedUntil!) - this.now() : this.debounceMs;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, Math.min(wait, 2 ** 31 - 1));
    this.timer.unref?.();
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
    if (this.quotaPaused()) {
      this.schedule();
      return false;
    }
    this.dirty = false;
    const run = this.writeChanges(this.getPayload());
    this.inFlight = run;
    const ok = await run;
    this.inFlight = null;
    if (!ok) {
      this.dirty = true;
      this.status.pendingSave = true;
      if (!this.timer) {
        const wait = this.quotaPaused() ? Date.parse(this.status.quotaPausedUntil!) - this.now() : 60_000;
        this.timer = setTimeout(() => {
          this.timer = null;
          void this.flush();
        }, Math.min(wait, 2 ** 31 - 1));
    this.timer.unref?.();
      }
      return false;
    }
    if (this.dirty) return this.flush();
    this.status.pendingSave = false;
    return true;
  }

  /** Paksa penyimpanan (tombol "Simpan ke cloud sekarang"). */
  async saveNow(): Promise<boolean> {
    if (!this.enabled) return false;
    // Permintaan manual: coba walau sedang menunggu reset kuota (mis. setelah billing diaktifkan).
    this.status.quotaPausedUntil = null;
    this.dirty = true;
    return this.flush();
  }

  /** Partisi yang isinya berbeda dari data dasar di cloud. */
  private dirtyPartitions(entries: Map<string, unknown>, hashes: Map<string, string>): { dirty: Set<string>; partOf: Map<string, string> } {
    const dirty = new Set<string>();
    const partOf = new Map<string, string>();
    for (const [k, v] of entries) {
      const pid = partitionOf(k, v);
      partOf.set(k, pid);
      const oldPid = this.basePart.get(k);
      if (oldPid !== pid || this.baseHashes.get(k) !== hashes.get(k)) {
        dirty.add(pid);
        if (oldPid) dirty.add(oldPid);
      }
    }
    for (const [k, pid] of this.basePart) if (!entries.has(k)) dirty.add(pid);
    return { dirty, partOf };
  }

  private async writeChanges(payload: Record<string, unknown>): Promise<boolean> {
    const db = this.db!;
    try {
      const flat = flattenPayload(payload, this.seqs);
      const hashes = new Map<string, string>();
      for (const [k, v] of flat.entries) hashes.set(k, hashValue(v));
      const upserts = [...hashes].filter(([k, h]) => this.savedHashes.get(k) !== h).map(([k]) => k);
      const removes = [...this.savedHashes.keys()].filter((k) => !hashes.has(k));
      const newBlobs = [...flat.blobs].filter(([id]) => !this.knownBlobs.has(id));
      if (!upserts.length && !removes.length && !newBlobs.length && !this.legacy && this.pointer) return true;
      // Dikemas sebelum menunggu jaringan: rekaman bisa berubah di memori selama penyimpanan berjalan.
      const delta = packJson({ u: Object.fromEntries(upserts.map((k) => [k, flat.entries.get(k)])), r: removes });

      // Deteksi server lain (beberapa instance Cloud Run) yang menulis salinan berbeda.
      const live = await db.get(POINTER_DOC);
      const liveSaved = live?.savedAt?.stringValue ?? null;
      const expected = this.pointer?.savedAt ?? (this.legacy ? liveSaved : null);
      if (liveSaved && liveSaved !== expected) {
        this.status.conflictDetectedAt = new Date(this.now()).toISOString();
        this.log('Peringatan: salinan di cloud ditulis oleh server lain. Atur Cloud Run agar hanya berjalan 1 instance.');
      }

      for (const [id, data] of newBlobs) {
        const parts = blobParts(data);
        await mapLimit(Array.from({ length: parts }, (_, i) => i), PARALLEL, (i) =>
          db.put(`x_${id}_${i}`, { data: data.slice(i * BLOB_PART_CHARS, (i + 1) * BLOB_PART_CHARS) })
        );
        this.knownBlobs.set(id, parts);
      }

      const savedAt = new Date(this.now()).toISOString();
      const p = this.pointer;
      const { dirty, partOf } = this.dirtyPartitions(flat.entries, hashes);
      // Biaya pemadatan = ukuran partisi yang berubah saja (partisi hari-hari lama tidak disentuh).
      const dirtyBytes = [...dirty].reduce((n, pid) => n + (this.manifest.get(pid)?.b ?? 0), 0);
      const compact =
        !p ||
        Boolean(this.legacy) ||
        p.deltaSeq + 1 > MAX_DELTAS ||
        delta.length > MAX_DELTA_BYTES ||
        p.deltaBytes + delta.length > Math.max(MIN_COMPACT_BYTES, dirtyBytes);

      if (compact) {
        // Tulis ulang hanya partisi yang berubah.
        const groups = new Map<string, Record<string, unknown>>();
        for (const [k, pid] of partOf) {
          if (!dirty.has(pid)) continue;
          if (!groups.has(pid)) groups.set(pid, {});
          groups.get(pid)![k] = flat.entries.get(k);
        }
        const manifest = new Map(this.manifest);
        const replaced: PartInfo[] = [];
        for (const pid of dirty) {
          const old = manifest.get(pid);
          if (old) replaced.push(old);
          manifest.delete(pid);
        }
        await mapLimit([...groups], PARALLEL, async ([pid, obj]) => {
          const enc = encodeSnapshot(obj);
          const g = newGen(this.now());
          for (let i = 0; i < enc.chunks.length; i++) await db.put(`p_${g}_${i}`, { data: enc.chunks[i] });
          manifest.set(pid, { g, c: enc.chunks.length, h: enc.sha256.slice(0, 16), b: enc.chunks.reduce((n, c) => n + c.length, 0) });
        });
        const mEnc = encodeSnapshot(Object.fromEntries([...manifest].sort(([a], [b]) => a.localeCompare(b))));
        const mGen = newGen(this.now());
        for (let i = 0; i < mEnc.chunks.length; i++) await db.put(`m_${mGen}_${i}`, { data: mEnc.chunks[i] });
        const baseBytes = [...manifest.values()].reduce((n, x) => n + x.b, 0);
        const next: PointerV4 = { format: 'part-v4', mGen, mChunks: mEnc.chunks.length, mSha: mEnc.sha256, deltaSeq: 0, deltaBytes: 0, baseBytes, savedAt };
        await db.put(POINTER_DOC, { ...next });

        // Bersihkan dokumen lama: partisi yang diganti, daftar partisi & catatan perubahan lama,
        // format lama, dan gambar yang tidak lagi dipakai. Kegagalan di sini tidak merusak data.
        const garbage: string[] = [];
        for (const old of replaced) for (let i = 0; i < old.c; i++) garbage.push(`p_${old.g}_${i}`);
        if (p) {
          for (let i = 0; i < p.mChunks; i++) garbage.push(`m_${p.mGen}_${i}`);
          for (let s = 1; s <= p.deltaSeq; s++) garbage.push(`d_${p.mGen}_${s}`);
        }
        if (this.legacy) garbage.push(...this.legacy);
        for (const [id, parts] of [...this.knownBlobs]) {
          if (flat.blobs.has(id)) continue;
          for (let i = 0; i < parts; i++) garbage.push(`x_${id}_${i}`);
          this.knownBlobs.delete(id);
        }
        await mapLimit(garbage, PARALLEL, (id) => db.remove(id).catch(() => undefined));
        this.legacy = null;
        this.pointer = next;
        this.manifest = manifest;
        this.baseHashes = hashes;
        this.basePart = partOf;
        this.status.lastSavedBytes = baseBytes;
      } else {
        const seq = p!.deltaSeq + 1;
        await db.put(`d_${p!.mGen}_${seq}`, { data: delta });
        const next: PointerV4 = { ...p!, deltaSeq: seq, deltaBytes: p!.deltaBytes + delta.length, savedAt };
        await db.put(POINTER_DOC, { ...next });
        this.pointer = next;
        this.status.lastSavedBytes = next.baseBytes + next.deltaBytes;
      }

      this.savedHashes = hashes;
      this.seqs = flat.seqs;
      this.status.lastSavedAt = savedAt;
      this.status.lastError = null;
      this.status.lastErrorAt = null;
      return true;
    } catch (err) {
      this.recordError(err);
      return false;
    }
  }
}
