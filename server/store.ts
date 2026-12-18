import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { UIN_KENDARI_FACULTIES, UIN_KENDARI_STUDY_PROGRAMS } from '../src/lib/uinKendariAcademics.ts';
import {
  buildOfficialDormitories,
  buildOfficialFloors,
  buildOfficialRoomId,
  buildOfficialRooms,
  createMudabbirahLantai4User,
  normalizeDefaultDormitoryImageUrl,
} from '../src/lib/mahadDormitoryCatalog.ts';
import { buildDefaultDataProtection, deduplicateUsers } from '../src/lib/dataProtection.ts';
import { sanitizeMahadProfilePayload } from '../src/lib/mahadProfile.ts';
import { isTrustedVerifiedFirebasePayload } from './googleAuthMatch.ts';
import type { MahadProfileContent, SimahadDataset } from '../src/types/simahad.ts';

export interface PasswordHashRecord {
  salt: string;
  hash: string;
}

export interface PersistedStorePayload {
  version: number;
  savedAt: string;
  dataset: SimahadDataset;
  adminPasscodeRecord: PasswordHashRecord | null;
  userPasswordRecords: Record<string, PasswordHashRecord>;
  pendingRegistrationPasswords: Record<string, PasswordHashRecord>;
  /** Kunci penandatangan sesi & QR yang dibuat server (bila tidak dipasang lewat env). */
  serverSecrets?: { qrToken: string; sessionToken: string };
}

const DATA_DIR = path.resolve(process.env.SIMAHAD_DATA_DIR || path.join(process.cwd(), 'data'));
const STORE_PATH = path.join(DATA_DIR, 'simahad-store.json');
const BACKUP_STORE_PATH = path.join(DATA_DIR, 'simahad-store.backup.json');
const DAILY_BACKUP_DIR = path.join(DATA_DIR, 'backups');

function migrateAssetPaths(dataset: SimahadDataset): SimahadDataset {
  const nowIso = new Date().toISOString();
  for (const dorm of dataset.dormitories ?? []) {
    dorm.imageUrl = normalizeDefaultDormitoryImageUrl(dorm.id, dorm.category, dorm.imageUrl);
  }
  if (!Array.isArray(dataset.registrationRequests)) {
    dataset.registrationRequests = [];
  }
  if (!Array.isArray(dataset.passwordResetRequests)) {
    dataset.passwordResetRequests = [];
  }
  if (dataset.institution && dataset.institution.heroBannerDataUrl === undefined) {
    dataset.institution.heroBannerDataUrl = null;
  }

  // Ensure faculties & study programs stay aligned with official UIN Kendari catalog while keeping custom additions
  const officialFacIds = new Set(UIN_KENDARI_FACULTIES.map((f) => f.id));
  const extraFaculties = (dataset.faculties ?? []).filter((f) => !officialFacIds.has(f.id));
  dataset.faculties = [...UIN_KENDARI_FACULTIES.map((f) => ({ ...f })), ...extraFaculties];

  const officialProdiIds = new Set(UIN_KENDARI_STUDY_PROGRAMS.map((p) => p.id));
  const extraProdis = (dataset.studyPrograms ?? []).filter((p) => !officialProdiIds.has(p.id));
  dataset.studyPrograms = [...UIN_KENDARI_STUDY_PROGRAMS.map((p) => ({ ...p })), ...extraProdis];

  // Ensure official Ma’had Putra (3 lantai, 43 kamar) & Ma’had Putri (4 lantai, 45 kamar) catalog
  const officialDorms = buildOfficialDormitories();
  const officialDormIds = new Set(officialDorms.map((d) => d.id));
  const existingDormMap = new Map((dataset.dormitories ?? []).map((d) => [d.id, d]));
  const mergedDorms = officialDorms.map((d) => {
    const existing = existingDormMap.get(d.id);
    return existing
      ? {
          ...d,
          status: existing.status,
          imageUrl: normalizeDefaultDormitoryImageUrl(d.id, d.category, existing.imageUrl),
        }
      : d;
  });
  const extraDorms = (dataset.dormitories ?? []).filter((d) => !officialDormIds.has(d.id));
  dataset.dormitories = [...mergedDorms, ...extraDorms];

  const officialFloors = buildOfficialFloors();
  const officialFloorIds = new Set(officialFloors.map((f) => f.id));
  const existingFloorMap = new Map((dataset.floors ?? []).map((f) => [f.id, f]));
  const mergedFloors = officialFloors.map((f) => {
    const existing = existingFloorMap.get(f.id);
    return existing
      ? {
          ...f,
          floorLeaderId: existing.floorLeaderId || f.floorLeaderId,
          mentorId: existing.mentorId || f.mentorId,
        }
      : f;
  });
  const extraFloors = (dataset.floors ?? []).filter((f) => !officialFloorIds.has(f.id));
  dataset.floors = [...mergedFloors, ...extraFloors];

  // Ensure Mudabbirah Lantai 4 Putri exists when seeded mudabbir accounts exist
  if (
    dataset.users.some((u) => u.id === 'usr_mudabbir_6') &&
    !dataset.users.some((u) => u.id === 'usr_mudabbir_7')
  ) {
    dataset.users.push(createMudabbirahLantai4User(nowIso));
  }

  // Migrate legacy 24-room catalog (room_floor_putra_* / room_floor_putri_*) to official 88-room catalog.
  // Setelah Admin mengedit sebaran kamar, daftar kamar tersimpan dipakai apa adanya (tidak diselaraskan ulang).
  const officialRooms = dataset.roomCatalogCustomized ? [] : buildOfficialRooms();
  const officialRoomIds = new Set(officialRooms.map((r) => r.id));
  const existingRoomMap = new Map((dataset.rooms ?? []).map((r) => [r.id, r]));
  const mergedRooms = officialRooms.map((r) => {
    const existing = existingRoomMap.get(r.id);
    return existing
      ? {
          ...r,
          capacity: existing.capacity || r.capacity,
          status: existing.status || r.status,
          inventorySummary: existing.inventorySummary || r.inventorySummary,
          ...(Array.isArray(existing.inventoryItems) ? { inventoryItems: existing.inventoryItems } : {}),
          occupiedCount: 0,
        }
      : { ...r, occupiedCount: 0 };
  });
  const extraNonLegacyRooms = (dataset.rooms ?? [])
    .filter((r) => !officialRoomIds.has(r.id) && !/^room_floor_(putra|putri)_\d+_\d+$/.test(r.id))
    .map((r) => ({ ...r, occupiedCount: 0 }));
  dataset.rooms = [...mergedRooms, ...extraNonLegacyRooms];

  const validRoomIds = new Set(dataset.rooms.map((r) => r.id));
  const floorRoomCounters = new Map<string, number>();

  // Remap any students pointing at legacy rooms (while preserving empty roomId for pending onboarding students)
  for (const stu of dataset.students ?? []) {
    if (stu.roomId && !validRoomIds.has(stu.roomId)) {
      const floorRooms = dataset.rooms.filter((r) => r.floorId === stu.floorId);
      const fallbackRooms =
        floorRooms.length > 0 ? floorRooms : dataset.rooms.filter((r) => r.dormitoryId === stu.dormitoryId);
      if (fallbackRooms.length > 0) {
        const key = stu.floorId || stu.dormitoryId;
        const idx = floorRoomCounters.get(key) ?? 0;
        const assigned = fallbackRooms[idx % fallbackRooms.length];
        floorRoomCounters.set(key, idx + 1);
        stu.roomId = assigned.id;
        stu.floorId = assigned.floorId;
        stu.dormitoryId = assigned.dormitoryId;
      }
    }
  }

  // Remap legacy roomTransfer & facilityReport references if present
  const legacyRoomMap: Record<string, { id: string; num: string }> = {
    room_floor_putra_1_1: { id: buildOfficialRoomId('dorm_putra', '1'), num: '1' },
    room_floor_putra_1_2: { id: buildOfficialRoomId('dorm_putra', '2'), num: '2' },
    room_floor_putra_2_3: { id: buildOfficialRoomId('dorm_putra', '16'), num: '16' },
    room_floor_putri_1_2: { id: buildOfficialRoomId('dorm_putri', '104'), num: '104' },
  };
  for (const trf of dataset.roomTransfers ?? []) {
    if (legacyRoomMap[trf.fromRoomId]) {
      trf.fromRoomId = legacyRoomMap[trf.fromRoomId].id;
      trf.fromRoomNumber = legacyRoomMap[trf.fromRoomId].num;
    }
    if (legacyRoomMap[trf.toRoomId]) {
      trf.toRoomId = legacyRoomMap[trf.toRoomId].id;
      trf.toRoomNumber = legacyRoomMap[trf.toRoomId].num;
    }
  }
  for (const rep of dataset.facilityReports ?? []) {
    if (legacyRoomMap[rep.roomId]) {
      rep.roomId = legacyRoomMap[rep.roomId].id;
      rep.roomNumber = legacyRoomMap[rep.roomId].num;
    }
  }

  // Recompute accurate occupiedCount for every room
  const countsByRoom = new Map<string, number>();
  for (const stu of dataset.students ?? []) {
    if (stu.roomId && validRoomIds.has(stu.roomId)) {
      countsByRoom.set(stu.roomId, (countsByRoom.get(stu.roomId) ?? 0) + 1);
    }
  }
  for (const rm of dataset.rooms) {
    rm.occupiedCount = countsByRoom.get(rm.id) ?? 0;
  }

  if (!dataset.dataProtection) {
    dataset.dataProtection = buildDefaultDataProtection(nowIso);
  }

  return dataset;
}

/** Validasi & migrasi payload dari sumber mana pun (berkas lokal atau salinan cloud). */
export function normalizePersistedPayload(parsed: unknown): PersistedStorePayload | null {
  const p = parsed as PersistedStorePayload | null;
  if (!p || !p.dataset || !Array.isArray(p.dataset.users)) return null;
  p.dataset = migrateAssetPaths(p.dataset);
  p.dataset.users = deduplicateUsers(p.dataset.users);
  p.userPasswordRecords = p.userPasswordRecords ?? {};
  p.pendingRegistrationPasswords = p.pendingRegistrationPasswords ?? {};
  p.adminPasscodeRecord = p.adminPasscodeRecord ?? null;
  return p;
}

function tryReadStoreFile(filePath: string): PersistedStorePayload | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    if (!raw.trim()) return null;
    return normalizePersistedPayload(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function loadPersistedStore(): PersistedStorePayload | null {
  // 1. Primary live store
  const primary = tryReadStoreFile(STORE_PATH);
  if (primary) return primary;

  // 2. Automatic fallback to rolling verified backup mirror
  const mirror = tryReadStoreFile(BACKUP_STORE_PATH);
  if (mirror) {
    console.warn('[SIMA’HAD Store] Memulihkan otomatis dari cadangan mirror simahad-store.backup.json.');
    return mirror;
  }

  // 3. Automatic fallback to newest daily snapshot
  try {
    if (fs.existsSync(DAILY_BACKUP_DIR)) {
      const files = fs
        .readdirSync(DAILY_BACKUP_DIR)
        .filter((f) => /^simahad-\d{4}-\d{2}-\d{2}\.json$/.test(f))
        .sort()
        .reverse();
      for (const file of files) {
        const snapshot = tryReadStoreFile(path.join(DAILY_BACKUP_DIR, file));
        if (snapshot) {
          console.warn(`[SIMA’HAD Store] Memulihkan otomatis dari snapshot harian ${file}.`);
          return snapshot;
        }
      }
    }
  } catch (err) {
    console.warn('[SIMA’HAD Store] Gagal memeriksa cadangan harian:', err);
  }

  return null;
}

export interface LocalStoreWriteResult {
  ok: boolean;
  savedAt?: string;
  bytes?: number;
  error?: string;
}

export interface LocalStoreDiagnostics {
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
  lastWriteError: string | null;
  lastWriteErrorAt: string | null;
}

let lastLocalWriteState: {
  savedAt: string | null;
  bytes: number | null;
  error: string | null;
  errorAt: string | null;
} = {
  savedAt: null,
  bytes: null,
  error: null,
  errorAt: null,
};

export function getLocalStoreDiagnostics(): LocalStoreDiagnostics {
  let storeExists = false;
  let storeBytes: number | null = null;
  let storeMtimeIso: string | null = null;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const stat = fs.statSync(STORE_PATH);
      storeExists = stat.isFile();
      storeBytes = stat.size;
      storeMtimeIso = stat.mtime.toISOString();
    }
  } catch {
    // non-fatal stat check
  }

  let mirrorExists = false;
  let mirrorBytes: number | null = null;
  try {
    if (fs.existsSync(BACKUP_STORE_PATH)) {
      const stat = fs.statSync(BACKUP_STORE_PATH);
      mirrorExists = stat.isFile();
      mirrorBytes = stat.size;
    }
  } catch {
    // non-fatal stat check
  }

  let dailySnapshotCount = 0;
  let latestDailySnapshot: string | null = null;
  try {
    if (fs.existsSync(DAILY_BACKUP_DIR)) {
      const snapshots = fs
        .readdirSync(DAILY_BACKUP_DIR)
        .filter((f) => /^simahad-\d{4}-\d{2}-\d{2}\.json$/.test(f))
        .sort();
      dailySnapshotCount = snapshots.length;
      latestDailySnapshot = snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;
    }
  } catch {
    // non-fatal directory scan
  }

  return {
    dataDir: DATA_DIR,
    storeFilePath: STORE_PATH,
    storeExists,
    storeBytes,
    mirrorExists,
    mirrorBytes,
    dailySnapshotDir: DAILY_BACKUP_DIR,
    dailySnapshotCount,
    latestDailySnapshot,
    lastSavedAt: lastLocalWriteState.savedAt ?? storeMtimeIso,
    lastSavedBytes: lastLocalWriteState.bytes ?? storeBytes,
    lastWriteError: lastLocalWriteState.error,
    lastWriteErrorAt: lastLocalWriteState.errorAt,
  };
}

export function savePersistedStore(payload: Omit<PersistedStorePayload, 'version' | 'savedAt'>): LocalStoreWriteResult {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const nowIso = new Date().toISOString();
    const serialized = JSON.stringify({
      version: 2,
      savedAt: nowIso,
      ...payload,
    });
    const bytes = Buffer.byteLength(serialized, 'utf-8');

    // Keep previous valid store as mirror backup before replacing primary store
    if (fs.existsSync(STORE_PATH)) {
      try {
        fs.copyFileSync(STORE_PATH, BACKUP_STORE_PATH);
      } catch {
        // non-fatal mirror copy
      }
    }

    const tmpPath = `${STORE_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, serialized, { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);

    lastLocalWriteState = {
      savedAt: nowIso,
      bytes,
      error: null,
      errorAt: null,
    };

    // Ensure rolling mirror is also up to date
    try {
      const tmpBackup = `${BACKUP_STORE_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      fs.writeFileSync(tmpBackup, serialized, { encoding: 'utf-8', mode: 0o600 });
      fs.renameSync(tmpBackup, BACKUP_STORE_PATH);
    } catch {
      // non-fatal mirror update
    }

    // Create daily immutable snapshot (max 14 days retained) for zero-data-loss protection
    try {
      if (!fs.existsSync(DAILY_BACKUP_DIR)) {
        fs.mkdirSync(DAILY_BACKUP_DIR, { recursive: true, mode: 0o700 });
      }
      const dateTag = nowIso.slice(0, 10);
      const dailyPath = path.join(DAILY_BACKUP_DIR, `simahad-${dateTag}.json`);
      if (!fs.existsSync(dailyPath)) {
        fs.writeFileSync(dailyPath, serialized, { encoding: 'utf-8', mode: 0o600 });
        const snapshots = fs
          .readdirSync(DAILY_BACKUP_DIR)
          .filter((f) => /^simahad-\d{4}-\d{2}-\d{2}\.json$/.test(f))
          .sort();
        while (snapshots.length > 14) {
          const oldest = snapshots.shift();
          if (oldest) fs.unlinkSync(path.join(DAILY_BACKUP_DIR, oldest));
        }
      }
    } catch {
      // non-fatal daily snapshot
    }

    return { ok: true, savedAt: nowIso, bytes };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    lastLocalWriteState = {
      ...lastLocalWriteState,
      error: message,
      errorAt: new Date().toISOString(),
    };
    console.error('[SIMA’HAD Store] Failed to persist state:', err);
    return { ok: false, error: message };
  }
}

// ============================================================================
// AUTOMATIC FIRESTORE HYDRATION FOR INSTITUTION BRANDING & MEDIA
// Ensures uploaded logo, hero banner, and official institution identity survive
// container restarts or redeploys without reverting to default assets.
// ============================================================================
const SAFE_CLOUD_IMAGE_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/;

interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

interface FirestoreRestDoc {
  fields?: Record<string, FirestoreRestValue>;
}

export function fromFirestoreRestValue(val: FirestoreRestValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('arrayValue' in val) {
    const items = val.arrayValue?.values;
    return Array.isArray(items) ? items.map((item) => fromFirestoreRestValue(item)) : [];
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields;
    if (!fields || typeof fields !== 'object') return {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreRestValue(v);
    }
    return out;
  }
  return undefined;
}

export function isDefaultSeedInstitution(
  inst: Pick<SimahadDataset['institution'], 'leaderName' | 'phone' | 'email' | 'updatedAt'>
): boolean {
  const updatedMs = Date.parse(inst.updatedAt || '');
  if (!Number.isFinite(updatedMs) || updatedMs <= Date.parse('1970-01-02T00:00:00.000Z')) {
    return true;
  }
  return (
    (inst.leaderName || '').trim() === 'Dr. H. Muh. Ikhsan, M.Ag.' &&
    (inst.phone || '').trim() === '(0401) 3193710' &&
    (inst.email || '').trim().toLowerCase() === 'mahad@iainkendari.ac.id'
  );
}

export function mergeInstitutionWithCloudFields(
  current: SimahadDataset['institution'],
  fields: Record<string, FirestoreRestValue>
): { merged: boolean; institution: SimahadDataset['institution'] } {
  const str = (key: string): string | undefined => {
    const val = fields[key]?.stringValue;
    return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
  };

  const cloudUpdatedAt = fields.updatedAt?.timestampValue || '';
  const localUpdatedMs = Date.parse(current.updatedAt || '');
  const cloudUpdatedMs = Date.parse(cloudUpdatedAt);
  const localIsSeed = isDefaultSeedInstitution(current);
  const cloudIsNewer =
    Number.isFinite(cloudUpdatedMs) &&
    (localIsSeed || !Number.isFinite(localUpdatedMs) || cloudUpdatedMs > localUpdatedMs);

  const next = { ...current };
  let merged = false;

  const cloudLogo = str('logoDataUrl');
  if (cloudLogo && SAFE_CLOUD_IMAGE_REGEX.test(cloudLogo) && cloudLogo.length <= 400000) {
    if (!next.logoDataUrl || cloudIsNewer) {
      if (next.logoDataUrl !== cloudLogo) {
        next.logoDataUrl = cloudLogo;
        merged = true;
      }
    }
  }

  const cloudHero = str('heroBannerDataUrl');
  if (cloudHero && SAFE_CLOUD_IMAGE_REGEX.test(cloudHero) && cloudHero.length <= 1400000) {
    if (!next.heroBannerDataUrl || cloudIsNewer) {
      if (next.heroBannerDataUrl !== cloudHero) {
        next.heroBannerDataUrl = cloudHero;
        merged = true;
      }
    }
  }

  if (cloudIsNewer) {
    const textFields: Array<
      keyof Pick<
        SimahadDataset['institution'],
        | 'appName'
        | 'fullName'
        | 'unitName'
        | 'parentInstitution'
        | 'tagline'
        | 'leaderName'
        | 'leaderTitle'
        | 'leaderNip'
        | 'address'
        | 'phone'
        | 'email'
        | 'website'
        | 'activeCoachingYear'
        | 'activePeriod'
      >
    > = [
      'appName',
      'fullName',
      'unitName',
      'parentInstitution',
      'tagline',
      'leaderName',
      'leaderTitle',
      'leaderNip',
      'address',
      'phone',
      'email',
      'website',
      'activeCoachingYear',
      'activePeriod',
    ];
    for (const key of textFields) {
      const val = str(key);
      if (val && val !== next[key]) {
        next[key] = val;
        merged = true;
      }
    }
    if (cloudUpdatedAt && next.updatedAt !== cloudUpdatedAt) {
      next.updatedAt = cloudUpdatedAt;
    }
  }

  return { merged, institution: next };
}

export function mergeMahadProfileWithCloudFields(
  current: SimahadDataset['institution'],
  fields: Record<string, FirestoreRestValue>
): { merged: boolean; institution: SimahadDataset['institution'] } {
  const cloudUpdatedAt = fields.updatedAt?.timestampValue || '';
  const cloudUpdatedMs = Date.parse(cloudUpdatedAt);
  const localProfileUpdatedMs = Date.parse(current.mahadProfile?.updatedAt || '');
  const localIsSeed =
    !current.mahadProfile ||
    !Number.isFinite(localProfileUpdatedMs) ||
    localProfileUpdatedMs <= Date.parse('1970-01-02T00:00:00.000Z');

  if (!Number.isFinite(cloudUpdatedMs)) {
    return { merged: false, institution: current };
  }
  if (!localIsSeed && cloudUpdatedMs <= localProfileUpdatedMs) {
    return { merged: false, institution: current };
  }

  const decoded: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    decoded[k] = fromFirestoreRestValue(v);
  }
  const actorName = typeof decoded.updatedBy === 'string' ? decoded.updatedBy : 'Administrator';
  const sanitized = sanitizeMahadProfilePayload(
    decoded as Partial<MahadProfileContent>,
    actorName,
    cloudUpdatedAt
  );

  return {
    merged: true,
    institution: {
      ...current,
      mahadProfile: sanitized,
    },
  };
}

async function fetchFirestorePublicDoc(
  projectId: string,
  databaseId: string,
  docPath: string
): Promise<Record<string, FirestoreRestValue> | null> {
  try {
    const dbSegment = encodeURIComponent(databaseId || '(default)');
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${dbSegment}/documents/${docPath}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const payload = (await res.json()) as FirestoreRestDoc;
    return payload?.fields && typeof payload.fields === 'object' ? payload.fields : null;
  } catch {
    return null;
  }
}

export async function hydrateInstitutionFromFirestore(
  projectId: string,
  databaseId: string,
  current: SimahadDataset['institution']
): Promise<{ merged: boolean; institution: SimahadDataset['institution'] }> {
  const [instFields, profileFields] = await Promise.all([
    fetchFirestorePublicDoc(projectId, databaseId, 'institutionSettings/main'),
    fetchFirestorePublicDoc(projectId, databaseId, 'mahadProfiles/main'),
  ]);

  let next = current;
  let merged = false;

  if (instFields) {
    const instRes = mergeInstitutionWithCloudFields(next, instFields);
    if (instRes.merged) {
      next = instRes.institution;
      merged = true;
    }
  }

  if (profileFields) {
    const profRes = mergeMahadProfileWithCloudFields(next, profileFields);
    if (profRes.merged) {
      next = profRes.institution;
      merged = true;
    }
  }

  return { merged, institution: next };
}

// ============================================================================
// CRYPTOGRAPHIC FIREBASE ID TOKEN VERIFIER (Google X.509 RSA-SHA256)
// ============================================================================
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function fetchGoogleFirebaseCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Gagal memuat sertifikat publik Firebase (${res.status}).`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

export interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId: string
): Promise<VerifiedFirebaseIdentity> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Format token autentikasi Firebase tidak valid.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
    iss?: string;
    aud?: string;
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    exp?: number;
    iat?: number;
    firebase?: {
      sign_in_provider?: string;
    };
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Algoritma atau key ID token Firebase tidak sah.');
  }

  const certs = await fetchGoogleFirebaseCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Sertifikat penanda tangan token Firebase tidak dikenali.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureOk = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
  if (!signatureOk) {
    throw new Error('Tanda tangan kriptografi token Firebase tidak valid.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  if (payload.iss !== expectedIssuer || payload.aud !== expectedProjectId) {
    throw new Error('Issuer atau audience token Firebase tidak sesuai dengan proyek SIMA’HAD.');
  }
  if (!payload.exp || payload.exp <= nowSec || !payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Token Firebase telah kedaluwarsa atau waktu terbit tidak valid.');
  }
  if (!isTrustedVerifiedFirebasePayload(payload)) {
    throw new Error('Akun Firebase harus menggunakan Google atau email yang terverifikasi.');
  }

  return {
    uid: payload.sub!,
    email: payload.email!.trim().toLowerCase(),
    emailVerified: true,
    displayName: typeof payload.name === 'string' ? payload.name : '',
  };
}
