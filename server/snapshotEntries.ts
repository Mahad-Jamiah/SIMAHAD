/**
 * Memecah data SIMA'HAD menjadi "entri" kecil agar penyimpanan cloud hanya menulis bagian
 * yang berubah (kuota Firestore dihitung per ukuran data yang ditulis).
 *
 *  - Setiap rekaman di koleksi ber-id (users, students, attendances, …) menjadi satu entri,
 *    lengkap dengan nomor urut `s` agar urutan daftar terjaga tanpa menulis ulang daftar id.
 *  - Peta kata sandi menjadi satu entri per akun.
 *  - Nilai lain (institution, pengaturan, dll.) menjadi satu entri masing-masing.
 *  - Gambar (data URL besar) dipisah menjadi "blob" yang ditulis sekali saja; entri hanya
 *    menyimpan penandanya.
 */
import crypto from 'node:crypto';

const BLOB_MIN_CHARS = 4096;
const BLOB_MARK = '\u0000blob:';
export const BLOB_PART_CHARS = 800_000;
const SEP = '\u0001';
const MAP_KEYS = new Set(['userPasswordRecords', 'pendingRegistrationPasswords']);

export type SeqState = Map<string, Map<string, number>>;

export interface FlattenResult {
  /** kunci entri → nilai (gambar sudah diganti penanda). */
  entries: Map<string, unknown>;
  /** sha → data URL gambar yang dirujuk. */
  blobs: Map<string, string>;
  /** Nomor urut rekaman per koleksi setelah penyimpanan ini. */
  seqs: SeqState;
}

export function hashValue(value: unknown): string {
  const text = JSON.stringify(value) ?? 'undefined';
  // crypto.hash (Node ≥ 21.7) jauh lebih cepat; createHash sebagai cadangan.
  return typeof crypto.hash === 'function' ? crypto.hash('sha1', text, 'base64') : crypto.createHash('sha1').update(text).digest('base64');
}

function blobId(data: string): string {
  return crypto.createHash('sha256').update(data).digest('hex').slice(0, 40);
}

export function blobParts(data: string): number {
  return Math.max(1, Math.ceil(data.length / BLOB_PART_CHARS));
}

function hasBlob(value: unknown): boolean {
  if (typeof value === 'string') return value.length >= BLOB_MIN_CHARS && value.startsWith('data:');
  if (Array.isArray(value)) return value.some(hasBlob);
  if (value && typeof value === 'object') {
    for (const k in value) if (hasBlob((value as Record<string, unknown>)[k])) return true;
  }
  return false;
}

/** Salin nilai, ganti string data:… yang besar dengan penanda blob (tanpa salinan bila tidak ada gambar). */
function extractBlobs(value: unknown, blobs: Map<string, string>): unknown {
  if (value && typeof value === 'object' && !hasBlob(value)) return value;
  return copyWithBlobs(value, blobs);
}

function copyWithBlobs(value: unknown, blobs: Map<string, string>): unknown {
  if (typeof value === 'string') {
    if (value.length >= BLOB_MIN_CHARS && value.startsWith('data:')) {
      const id = blobId(value);
      blobs.set(id, value);
      return `${BLOB_MARK}${id}:${blobParts(value)}`;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => copyWithBlobs(v, blobs));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = copyWithBlobs(v, blobs);
    return out;
  }
  return value;
}

/** Daftar penanda blob (id, jumlah bagian) di dalam nilai. */
export function collectBlobRefs(value: unknown, out = new Map<string, number>()): Map<string, number> {
  if (typeof value === 'string') {
    if (value.startsWith(BLOB_MARK)) {
      const [id, parts] = value.slice(BLOB_MARK.length).split(':');
      out.set(id, Number(parts) || 1);
    }
  } else if (Array.isArray(value)) {
    for (const v of value) collectBlobRefs(v, out);
  } else if (value && typeof value === 'object') {
    for (const v of Object.values(value)) collectBlobRefs(v, out);
  }
  return out;
}

export function restoreBlobs(value: unknown, data: Map<string, string>): unknown {
  if (typeof value === 'string') {
    if (value.startsWith(BLOB_MARK)) {
      const id = value.slice(BLOB_MARK.length).split(':')[0];
      const found = data.get(id);
      if (found === undefined) throw new Error(`Gambar ${id.slice(0, 8)} tidak ditemukan di cloud.`);
      return found;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => restoreBlobs(v, data));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = restoreBlobs(v, data);
    return out;
  }
  return value;
}

function isIdCollection(list: unknown[]): list is Array<{ id: string }> {
  const seen = new Set<string>();
  for (const item of list) {
    const id = (item as { id?: unknown })?.id;
    if (!item || typeof item !== 'object' || typeof id !== 'string' || seen.has(id)) return false;
    seen.add(id);
  }
  return true;
}

/** Nomor urut stabil: rekaman lama mempertahankan nomornya, rekaman baru disisipkan di antaranya. */
export function assignSeqs(ids: string[], prev: Map<string, number> | undefined): number[] {
  const n = ids.length;
  const renumber = () => ids.map((_, i) => i);
  if (!prev || prev.size === 0) return renumber();
  let last = -Infinity;
  for (const id of ids) {
    const s = prev.get(id);
    if (s === undefined) continue;
    if (s <= last) return renumber();
    last = s;
  }
  const seqs: Array<number | undefined> = ids.map((id) => prev.get(id));
  let i = 0;
  while (i < n) {
    if (seqs[i] !== undefined) {
      i++;
      continue;
    }
    let j = i;
    while (j < n && seqs[j] === undefined) j++;
    const k = j - i;
    const lo = i > 0 ? seqs[i - 1]! : undefined;
    const hi = j < n ? seqs[j]! : undefined;
    for (let t = 0; t < k; t++) {
      if (lo === undefined && hi === undefined) seqs[i + t] = t;
      else if (lo === undefined) seqs[i + t] = hi! - (k - t);
      else if (hi === undefined) seqs[i + t] = lo + 1 + t;
      else {
        const step = (hi - lo) / (k + 1);
        if (step < 1e-9) return renumber();
        seqs[i + t] = lo + step * (t + 1);
      }
    }
    i = j;
  }
  return seqs as number[];
}

export function flattenPayload(payload: Record<string, unknown>, prevSeqs: SeqState): FlattenResult {
  const entries = new Map<string, unknown>();
  const blobs = new Map<string, string>();
  const seqs: SeqState = new Map();

  for (const [key, value] of Object.entries(payload)) {
    if (key === 'dataset' && value && typeof value === 'object') {
      for (const [dk, dv] of Object.entries(value as Record<string, unknown>)) {
        if (Array.isArray(dv) && isIdCollection(dv)) {
          entries.set(`D:${dk}`, 1);
          const ids = dv.map((r) => r.id);
          const s = assignSeqs(ids, prevSeqs.get(dk));
          const seqMap = new Map<string, number>();
          dv.forEach((rec, idx) => {
            seqMap.set(rec.id, s[idx]);
            entries.set(`R:${dk}${SEP}${rec.id}`, { s: s[idx], v: extractBlobs(rec, blobs) });
          });
          seqs.set(dk, seqMap);
        } else if (dv !== undefined) {
          entries.set(`V:${dk}`, extractBlobs(dv, blobs));
        }
      }
    } else if (MAP_KEYS.has(key) && value && typeof value === 'object' && !Array.isArray(value)) {
      entries.set(`M:${key}`, 1);
      for (const [mk, mv] of Object.entries(value as Record<string, unknown>)) entries.set(`E:${key}${SEP}${mk}`, mv);
    } else if (value !== undefined) {
      entries.set(`P:${key}`, extractBlobs(value, blobs));
    }
  }
  return { entries, blobs, seqs };
}

/** Susun kembali payload dari entri (gambar masih berupa penanda). */
export function unflattenEntries(entries: Map<string, unknown>): { payload: Record<string, unknown>; seqs: SeqState } {
  const payload: Record<string, unknown> = {};
  const dataset: Record<string, unknown> = {};
  const lists = new Map<string, Array<{ s: number; v: unknown; id: string }>>();
  for (const [key, value] of entries) {
    const kind = key.slice(0, 2);
    const rest = key.slice(2);
    if (kind === 'D:') {
      if (!lists.has(rest)) lists.set(rest, []);
    } else if (kind === 'R:') {
      const [coll, id] = rest.split(SEP);
      if (!lists.has(coll)) lists.set(coll, []);
      const rec = value as { s: number; v: unknown };
      lists.get(coll)!.push({ s: rec.s, v: rec.v, id });
    } else if (kind === 'V:') {
      dataset[rest] = value;
    } else if (kind === 'M:') {
      if (!payload[rest]) payload[rest] = {};
    } else if (kind === 'E:') {
      const [mapKey, sub] = rest.split(SEP);
      const target = (payload[mapKey] ??= {}) as Record<string, unknown>;
      target[sub] = value;
    } else if (kind === 'P:') {
      payload[rest] = value;
    }
  }
  const seqs: SeqState = new Map();
  for (const [coll, items] of lists) {
    items.sort((a, b) => a.s - b.s);
    dataset[coll] = items.map((x) => x.v);
    seqs.set(coll, new Map(items.map((x) => [x.id, x.s])));
  }
  payload.dataset = dataset;
  return { payload, seqs };
}

/**
 * Koleksi yang bertambah setiap hari: dipartisi per tanggal agar data hari-hari lama
 * tidak pernah ditulis ulang. Koleksi lain yang bertanggal dipartisi per bulan.
 */
const DAILY_COLLECTIONS = new Set([
  'attendances',
  'attendanceSessions',
  'notifications',
  'auditLogs',
  'mutabaahEntries',
  'halaqahMeetings',
  'tahfidzRecords',
  'languageRecords',
]);
/** Kolom tanggal yang tidak berubah setelah rekaman dibuat (urutan prioritas). */
const DATE_FIELDS = ['recordedAt', 'createdAt', 'submittedAt', 'openedAt', 'date'];
const DAY_RE = /^\d{4}-\d{2}-\d{2}/;

/** Nama partisi penyimpanan untuk sebuah entri. */
export function partitionOf(key: string, value: unknown): string {
  const kind = key.slice(0, 2);
  if (kind === 'E:' || kind === 'M:') return `map:${key.slice(2).split(SEP)[0]}`;
  if (kind !== 'R:' && kind !== 'D:') return 'core';
  const coll = key.slice(2).split(SEP)[0];
  if (kind === 'D:') return `c:${coll}`;
  const rec = (value as { v?: Record<string, unknown> })?.v;
  if (rec && typeof rec === 'object') {
    for (const f of DATE_FIELDS) {
      const d = rec[f];
      if (typeof d === 'string' && DAY_RE.test(d)) {
        return DAILY_COLLECTIONS.has(coll) ? `c:${coll}@${d.slice(0, 10)}` : `c:${coll}@${d.slice(0, 7)}`;
      }
    }
  }
  return `c:${coll}`;
}
