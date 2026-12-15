import crypto from 'node:crypto';
import { deduplicateUsers } from '../src/lib/dataProtection.ts';
import { normalizeIdentityCode } from '../src/lib/staffRoles.ts';
import { normalizeDefaultDormitoryImageUrl } from '../src/lib/mahadDormitoryCatalog.ts';
import type {
  Activity,
  Announcement,
  CoachingJournal,
  DataProtectionState,
  Dormitory,
  EvaluationRecord,
  FacilityReport,
  InstitutionSettings,
  LetterRecord,
  PermissionRequest,
  AccountRegistrationRequest,
  SimahadDataset,
  Student,
  UserAccount,
} from '../src/types/simahad.ts';
import type { PasswordHashRecord } from './store.ts';

export interface FirebaseRuntimeConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

export interface FirebaseSignInResult {
  idToken: string;
  uid: string;
  email: string;
  emailVerified: boolean;
}

type FirestorePrimitive =
  | { stringValue: string }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { nullValue: null };

interface FirestoreDocumentJson {
  name?: string;
  fields?: Record<string, FirestorePrimitive>;
}

const VALID_DOC_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function isSafeFirestoreDocId(id: string | undefined | null): id is string {
  return typeof id === 'string' && VALID_DOC_ID_REGEX.test(id);
}

function buildSyntheticManualEmailAlias(rawEmail: string): string {
  const clean = rawEmail.trim().toLowerCase();
  const digest = crypto.createHash('sha256').update(clean).digest('hex').slice(0, 24);
  return `email.${digest}@manual.simahad.internal`;
}

/**
 * Deterministic synthetic login email aliases for Email, NIP, NIM, and Non-ASN Identity Numbers
 * so manual login + password survives Cloud Run cold starts WITHOUT ever creating an unverified
 * Email/Password Firebase Auth record on the user's real Gmail (which would collide with Google Sign-In).
 */
export function buildSyntheticAuthEmails(
  user: Pick<UserAccount, 'email' | 'nip' | 'nim' | 'identityNumber'>
): string[] {
  const out = new Set<string>();
  const email = (user.email || '').trim().toLowerCase();
  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    if (email.endsWith('.simahad.internal')) {
      out.add(email);
    } else {
      out.add(buildSyntheticManualEmailAlias(email));
    }
  }
  const normNip = normalizeIdentityCode(user.nip);
  if (normNip.length >= 6) {
    out.add(`nip.${normNip}@pengurus.simahad.internal`);
  }
  const normNim = normalizeIdentityCode(user.nim);
  if (normNim.length >= 5) {
    out.add(`nim.${normNim}@mahasantri.simahad.internal`);
  }
  const normId = normalizeIdentityCode(user.identityNumber);
  if (normId.length >= 5) {
    out.add(`id.${normId}@pengurus.simahad.internal`);
  }
  return Array.from(out);
}

/**
 * Candidate Firebase Auth login emails for a raw manual login identifier
 * (Email, NIP, NIM, or NIK/ID Pengurus). Checks the non-colliding synthetic alias first,
 * and falls back to the raw email for read-only legacy compatibility.
 */
export function buildCandidateAuthEmailsForIdentifier(rawIdentifier: string): string[] {
  const trimmed = rawIdentifier.trim().toLowerCase();
  if (!trimmed) return [];
  if (trimmed.includes('@')) {
    if (trimmed.endsWith('.simahad.internal')) {
      return [trimmed];
    }
    return [buildSyntheticManualEmailAlias(trimmed), trimmed];
  }
  const norm = normalizeIdentityCode(rawIdentifier);
  if (!norm) return [];
  return [
    `nip.${norm}@pengurus.simahad.internal`,
    `nim.${norm}@mahasantri.simahad.internal`,
    `id.${norm}@pengurus.simahad.internal`,
  ];
}

function encodeFsValue(value: unknown): FirestorePrimitive | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return undefined;
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === 'string') return { stringValue: value };
  return undefined;
}

function encodeFields(obj: Record<string, unknown>, timestampKeys: string[] = []): Record<string, FirestorePrimitive> {
  const fields: Record<string, FirestorePrimitive> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined || val === null) continue;
    if (timestampKeys.includes(key) && typeof val === 'string' && val.trim().length > 0) {
      fields[key] = { timestampValue: val };
      continue;
    }
    const encoded = encodeFsValue(val);
    if (encoded) fields[key] = encoded;
  }
  return fields;
}

function decodeFsFields(fields?: Record<string, FirestorePrimitive>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [key, val] of Object.entries(fields)) {
    if (!val || typeof val !== 'object') continue;
    if ('stringValue' in val) out[key] = val.stringValue;
    else if ('booleanValue' in val) out[key] = val.booleanValue;
    else if ('integerValue' in val) out[key] = Number(val.integerValue);
    else if ('doubleValue' in val) out[key] = Number(val.doubleValue);
    else if ('timestampValue' in val) out[key] = val.timestampValue;
    else if ('nullValue' in val) out[key] = null;
  }
  return out;
}

function getDocsBaseUrl(cfg: FirebaseRuntimeConfig): string {
  const dbSeg = encodeURIComponent(cfg.firestoreDatabaseId || '(default)');
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${dbSeg}/documents`;
}

function getDocResourceName(cfg: FirebaseRuntimeConfig, relPath: string): string {
  const dbSeg = cfg.firestoreDatabaseId || '(default)';
  return `projects/${cfg.projectId}/databases/${dbSeg}/documents/${relPath}`;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function extractGoogleErrorSummary(rawBody: string): string {
  const trimmed = (rawBody || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed) as { error?: { message?: string; status?: string } | string };
    if (typeof parsed?.error === 'string') return parsed.error.slice(0, 180);
    if (parsed?.error && typeof parsed.error === 'object') {
      const msg = [parsed.error.status, parsed.error.message].filter(Boolean).join(': ');
      if (msg) return msg.slice(0, 180);
    }
  } catch {
    // fallback to single-line text
  }
  return trimmed.replace(/\s+/g, ' ').slice(0, 180);
}

// ============================================================================
// FIREBASE AUTH IDENTITY TOOLKIT REST (NO ADMIN SDK IAM REQUIRED)
// ============================================================================
export async function signInFirebaseEmailPassword(
  cfg: FirebaseRuntimeConfig,
  email: string,
  password: string
): Promise<FirebaseSignInResult | null> {
  if (!cfg.apiKey || !email || !password) return null;
  try {
    const res = await fetchWithTimeout(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
      7000
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { idToken?: string; localId?: string; email?: string };
    if (!data.idToken || !data.localId) return null;
    // Decode JWT payload locally to read email_verified flag safely
    let emailVerified = false;
    try {
      const payloadStr = Buffer.from(data.idToken.split('.')[1] || '', 'base64url').toString('utf-8');
      const parsed = JSON.parse(payloadStr) as { email_verified?: boolean };
      emailVerified = parsed.email_verified === true;
    } catch {
      emailVerified = false;
    }
    return {
      idToken: data.idToken,
      uid: data.localId,
      email: (data.email || email).trim().toLowerCase(),
      emailVerified,
    };
  } catch {
    return null;
  }
}

export async function signInFirebaseManualIdentifier(
  cfg: FirebaseRuntimeConfig,
  rawIdentifier: string,
  password: string
): Promise<FirebaseSignInResult | null> {
  const candidates = buildCandidateAuthEmailsForIdentifier(rawIdentifier);
  for (const email of candidates) {
    const result = await signInFirebaseEmailPassword(cfg, email, password);
    if (result) return result;
  }
  return null;
}

/**
 * Provisions Firebase Auth Email/Password credential(s) for a user so manual login
 * survives Cloud Run cold starts. Non-fatal if an email already exists.
 */
export async function provisionFirebaseManualCredentials(
  cfg: FirebaseRuntimeConfig,
  user: Pick<UserAccount, 'email' | 'nip' | 'nim' | 'identityNumber'>,
  password: string
): Promise<{ uids: string[]; primaryUid?: string; verifiedEmails: string[] }> {
  const uids: string[] = [];
  const verifiedEmails: string[] = [];
  if (!cfg.apiKey || password.length < 8) return { uids, verifiedEmails };
  const emails = buildSyntheticAuthEmails(user);

  for (const email of emails) {
    try {
      const signUpRes = await fetchWithTimeout(
        `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(cfg.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, returnSecureToken: true }),
        },
        7000
      );
      if (signUpRes.ok) {
        const created = (await signUpRes.json()) as { localId?: string };
        if (created.localId) uids.push(created.localId);
        verifiedEmails.push(email);
        continue;
      }
      // If email already exists, verify if password matches so we know its Firebase UID
      const signedIn = await signInFirebaseEmailPassword(cfg, email, password);
      if (signedIn?.uid) {
        uids.push(signedIn.uid);
        verifiedEmails.push(signedIn.email || email);
      }
    } catch {
      // Non-fatal; never break local account creation
    }
  }

  return { uids, primaryUid: uids[0], verifiedEmails };
}

// ============================================================================
// FIRESTORE REST READ / WRITE PRIMITIVES (USING VERIFIED USER ID TOKEN)
// ============================================================================
async function getFirestoreDoc(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  relPath: string
): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetchWithTimeout(
      `${getDocsBaseUrl(cfg)}/${relPath}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${idToken}` },
      },
      7000
    );
    if (!res.ok) return null;
    const json = (await res.json()) as FirestoreDocumentJson;
    if (!json?.fields) return null;
    return decodeFsFields(json.fields);
  } catch {
    return null;
  }
}

async function listFirestoreCollection(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  collectionPath: string,
  pageSize = 300
): Promise<Array<{ docId: string; data: Record<string, unknown> }>> {
  const results: Array<{ docId: string; data: Record<string, unknown> }> = [];
  let pageToken = '';
  try {
    for (let page = 0; page < 5; page += 1) {
      const qs = new URLSearchParams({ pageSize: String(pageSize) });
      if (pageToken) qs.set('pageToken', pageToken);
      const res = await fetchWithTimeout(
        `${getDocsBaseUrl(cfg)}/${collectionPath}?${qs.toString()}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${idToken}` },
        },
        8000
      );
      if (!res.ok) break;
      const json = (await res.json()) as {
        documents?: FirestoreDocumentJson[];
        nextPageToken?: string;
      };
      for (const d of json.documents ?? []) {
        const docId = (d.name || '').split('/').pop() || '';
        if (docId && d.fields) {
          results.push({ docId, data: decodeFsFields(d.fields) });
        }
      }
      if (!json.nextPageToken) break;
      pageToken = json.nextPageToken;
    }
  } catch {
    // Non-fatal
  }
  return results;
}

async function upsertFirestoreDoc(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  relPath: string,
  rawFields: Record<string, unknown>,
  options: { hasCreatedAt?: boolean } = {}
): Promise<boolean> {
  try {
    const existing = await getFirestoreDoc(cfg, idToken, relPath);
    const hasCreatedAt = Boolean(options.hasCreatedAt);
    const fieldsPayload: Record<string, unknown> = { ...rawFields };
    const timestampKeys: string[] = [];

    const updateTransforms: Array<{ fieldPath: string; setToServerValue: 'REQUEST_TIME' }> = [
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ];

    if (hasCreatedAt) {
      if (existing && typeof existing.createdAt === 'string') {
        fieldsPayload.createdAt = existing.createdAt;
        timestampKeys.push('createdAt');
      } else {
        delete fieldsPayload.createdAt;
        updateTransforms.push({ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' });
      }
    }
    delete fieldsPayload.updatedAt;

    const encoded = encodeFields(fieldsPayload, timestampKeys);
    const commitUrl = `${getDocsBaseUrl(cfg)}:commit`;
    const res = await fetchWithTimeout(
      commitUrl,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: getDocResourceName(cfg, relPath),
                fields: encoded,
              },
              updateTransforms,
            },
          ],
        }),
      },
      8000
    );
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      console.warn(`[SIMA’HAD Cloud] Gagal menyimpan ${relPath} (${res.status}): ${extractGoogleErrorSummary(errBody)}`);
      return false;
    }
    return true;
  } catch (err) {
    console.warn(`[SIMA’HAD Cloud] Exception saat menyimpan ${relPath}:`, err instanceof Error ? err.message : err);
    return false;
  }
}

// ============================================================================
// STRICT SCHEMA-VALIDATED DOCUMENT MAPPERS (MATCHING firestore.rules)
// ============================================================================
export function mapUserPublicDoc(user: UserAccount, docUid: string): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    uid: docUid,
    fullName: (user.fullName || 'Pengguna SIMA’HAD').slice(0, 150),
    role: user.role,
    status: user.status,
  };
  if (isSafeFirestoreDocId(user.id)) payload.id = user.id;
  if (user.gender === 'PUTRA' || user.gender === 'PUTRI') payload.gender = user.gender;
  if (user.roleLabel) payload.roleLabel = user.roleLabel.slice(0, 80);
  if (user.staffCategory) payload.staffCategory = user.staffCategory.slice(0, 40);
  if (user.employmentStatus) payload.employmentStatus = user.employmentStatus.slice(0, 20);
  if (user.positionUnit) payload.positionUnit = user.positionUnit.slice(0, 150);
  if (user.scopeDormitoryId) payload.scopeDormitoryId = user.scopeDormitoryId.slice(0, 128);
  if (user.scopeFloorId) payload.scopeFloorId = user.scopeFloorId.slice(0, 128);
  if (user.studentId) payload.studentId = user.studentId.slice(0, 128);
  if (typeof user.requiresProfileOnboarding === 'boolean') {
    payload.requiresProfileOnboarding = user.requiresProfileOnboarding;
  }
  if (user.lastLoginAt) payload.lastLoginAt = user.lastLoginAt.slice(0, 40);
  return payload;
}

export function mapUserPrivateDoc(
  user: UserAccount,
  docUid: string,
  pwdRecord?: PasswordHashRecord | null
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    uid: docUid,
    email: (user.email || 'user@simahad.internal').slice(0, 200),
  };
  if (user.phone) payload.phone = user.phone.slice(0, 30);
  if (user.nim) payload.nim = user.nim.slice(0, 40);
  if (user.nip) payload.nip = user.nip.slice(0, 40);
  if (user.identityNumber) payload.identityNumber = user.identityNumber.slice(0, 50);
  if (user.identityType) payload.identityType = user.identityType.slice(0, 30);
  if (user.address) payload.address = user.address.slice(0, 300);
  if (user.bioNote) payload.bioNote = user.bioNote.slice(0, 300);
  if (user.photoDataUrl && user.photoDataUrl.length <= 460000) {
    payload.photoDataUrl = user.photoDataUrl;
  } else {
    payload.photoDataUrl = '';
  }
  if (pwdRecord?.salt && pwdRecord?.hash) {
    payload.passwordSalt = pwdRecord.salt.slice(0, 128);
    payload.passwordHash = pwdRecord.hash.slice(0, 256);
  }
  return payload;
}

// ============================================================================
// TARGETED REAL-TIME CLOUD WRITES
// ============================================================================
export async function syncSystemMetaToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  dataset: SimahadDataset,
  adminPasscodeRecord: PasswordHashRecord | null
): Promise<boolean> {
  const dp = dataset.dataProtection;
  const payload: Record<string, unknown> = {
    demoSeeded: Boolean(dataset.demoSeeded),
    locked: Boolean(dp?.locked ?? true),
    protectPrimarySuperAdmin: true,
    protectRegisteredUsers: true,
    protectCoachingData: true,
    protectWebsiteMedia: true,
    lockedBy: (dp?.lockedBy || 'Super Admin').slice(0, 150),
    lockedAt: (dp?.lockedAt || new Date().toISOString()).slice(0, 40),
  };
  if (adminPasscodeRecord?.salt && adminPasscodeRecord?.hash) {
    payload.adminPasscodeSalt = adminPasscodeRecord.salt.slice(0, 128);
    payload.adminPasscodeHash = adminPasscodeRecord.hash.slice(0, 256);
  }
  return upsertFirestoreDoc(cfg, idToken, 'systemMeta/state', payload, { hasCreatedAt: false });
}

export async function syncUserAccountToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  user: UserAccount,
  pwdRecord?: PasswordHashRecord | null,
  extraDocUids: string[] = []
): Promise<boolean> {
  const targetUids = new Set<string>();
  const primaryUid = isSafeFirestoreDocId(user.uid) ? user.uid : isSafeFirestoreDocId(user.id) ? user.id : '';
  if (primaryUid) targetUids.add(primaryUid);
  for (const extra of extraDocUids) {
    if (isSafeFirestoreDocId(extra)) targetUids.add(extra);
  }
  let ok = false;
  for (const docUid of targetUids) {
    const pubOk = await upsertFirestoreDoc(cfg, idToken, `users/${docUid}`, mapUserPublicDoc(user, docUid), {
      hasCreatedAt: true,
    });
    const privOk = await upsertFirestoreDoc(
      cfg,
      idToken,
      `users/${docUid}/private/info`,
      mapUserPrivateDoc(user, docUid, pwdRecord),
      { hasCreatedAt: false }
    );
    if (pubOk && privOk) ok = true;
  }
  return ok;
}

async function deleteFirestoreDoc(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  relPath: string
): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(
      `${getDocsBaseUrl(cfg)}/${relPath}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${idToken}` },
      },
      8000
    );
    if (res.ok || res.status === 404) {
      return true;
    }
    const errBody = await res.text().catch(() => '');
    console.warn(`[SIMA’HAD Cloud] Gagal menghapus ${relPath} (${res.status}): ${extractGoogleErrorSummary(errBody)}`);
    return false;
  } catch (err) {
    console.warn(`[SIMA’HAD Cloud] Exception saat menghapus ${relPath}:`, err instanceof Error ? err.message : err);
    return false;
  }
}

export async function deleteUserAccountFromCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  user: Pick<UserAccount, 'id' | 'uid'>
): Promise<boolean> {
  const docIds = new Set<string>();
  if (isSafeFirestoreDocId(user.uid)) docIds.add(user.uid);
  if (isSafeFirestoreDocId(user.id)) docIds.add(user.id);
  if (docIds.size === 0) return false;

  let allOk = true;
  for (const docId of docIds) {
    // Delete private PII subdocument first while parent user document still exists
    const privOk = await deleteFirestoreDoc(cfg, idToken, `users/${docId}/private/info`);
    const pubOk = await deleteFirestoreDoc(cfg, idToken, `users/${docId}`);
    if (!privOk || !pubOk) allOk = false;
  }
  return allOk;
}

export async function deleteStudentFromCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  studentId: string
): Promise<boolean> {
  if (!isSafeFirestoreDocId(studentId)) return false;
  return deleteFirestoreDoc(cfg, idToken, `students/${studentId}`);
}

export async function syncInstitutionSettingsToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  inst: InstitutionSettings
): Promise<boolean> {
  const payload: Record<string, unknown> = {
    appName: (inst.appName || 'SIMA’HAD').slice(0, 60),
    fullName: (inst.fullName || 'Sistem Informasi Ma’had Al-Jami’ah UIN Kendari').slice(0, 200),
    unitName: (inst.unitName || 'UPT. Ma’had Al-Jami’ah').slice(0, 150),
    parentInstitution: (inst.parentInstitution || 'Universitas Islam Negeri Kendari').slice(0, 150),
    tagline: (inst.tagline || '').slice(0, 200),
    leaderName: (inst.leaderName || '').slice(0, 150),
    leaderTitle: (inst.leaderTitle || '').slice(0, 120),
    leaderNip: (inst.leaderNip || '').slice(0, 40),
    address: (inst.address || '').slice(0, 300),
    phone: (inst.phone || '').slice(0, 40),
    email: (inst.email || '').slice(0, 150),
    website: (inst.website || '').slice(0, 200),
    logoDataUrl: inst.logoDataUrl && inst.logoDataUrl.length <= 350000 ? inst.logoDataUrl : '',
    heroBannerDataUrl: inst.heroBannerDataUrl && inst.heroBannerDataUrl.length <= 750000 ? inst.heroBannerDataUrl : '',
    activeCoachingYear: (inst.activeCoachingYear || '').slice(0, 40),
    activePeriod: (inst.activePeriod || '').slice(0, 60),
    lateThresholdMinutes: Math.max(5, Math.min(60, Math.round(inst.lateThresholdMinutes || 15))),
  };
  return upsertFirestoreDoc(cfg, idToken, 'institutionSettings/main', payload, { hasCreatedAt: false });
}

export async function syncStudentToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  stu: Student
): Promise<boolean> {
  if (!isSafeFirestoreDocId(stu.id)) return false;
  const cleanNim = (stu.nim || '00000').replace(/[^0-9A-Za-z-]/g, '').slice(0, 30) || '00000';
  const payload: Record<string, unknown> = {
    id: stu.id,
    userId: (stu.userId || '').slice(0, 128),
    nim: cleanNim.length >= 5 ? cleanNim : cleanNim.padEnd(5, '0'),
    fullName: (stu.fullName || 'Mahasantri').slice(0, 150),
    gender: stu.gender === 'PUTRI' ? 'PUTRI' : 'PUTRA',
    facultyId: (stu.facultyId || 'fac_ftik').slice(0, 128),
    studyProgramId: (stu.studyProgramId || 'prodi_pai').slice(0, 128),
    cohort: (stu.cohort || '').slice(0, 10),
    kipStatus: stu.kipStatus,
    coachingStatus: stu.coachingStatus,
    dormitoryId: (stu.dormitoryId || '').slice(0, 128),
    floorId: (stu.floorId || '').slice(0, 128),
    roomId: (stu.roomId || '').slice(0, 128),
    mentorId: (stu.mentorId || '').slice(0, 128),
    floorLeaderId: (stu.floorLeaderId || '').slice(0, 128),
    phone: (stu.phone || '').slice(0, 30),
    email: (stu.email || '').slice(0, 200),
    nik: (stu.nik || '').slice(0, 30),
    birthPlaceDate: (stu.birthPlaceDate || '').slice(0, 120),
    address: (stu.address || '').slice(0, 300),
    city: (stu.city || '').slice(0, 100),
    province: (stu.province || '').slice(0, 100),
    fatherName: (stu.fatherName || '').slice(0, 120),
    fatherPhone: (stu.fatherPhone || '').slice(0, 30),
    motherName: (stu.motherName || '').slice(0, 120),
    motherPhone: (stu.motherPhone || '').slice(0, 30),
    guardianName: (stu.guardianName || '').slice(0, 120),
    guardianPhone: (stu.guardianPhone || '').slice(0, 30),
    guardianContact: (stu.guardianContact || '').slice(0, 160),
    emergencyContact: (stu.emergencyContact || '').slice(0, 140),
    quranMemorizationCategory: (stu.quranMemorizationCategory || '').slice(0, 40),
    quranMemorizationCustom: (stu.quranMemorizationCustom || '').slice(0, 120),
    hadithMemorizationCategory: (stu.hadithMemorizationCategory || '').slice(0, 40),
    hadithMemorizationCustom: (stu.hadithMemorizationCustom || '').slice(0, 120),
    foreignLanguages: Array.isArray(stu.foreignLanguages) ? stu.foreignLanguages.slice(0, 10) : [],
    foreignLanguageCustom: (stu.foreignLanguageCustom || '').slice(0, 160),
    sportsInterest: (stu.sportsInterest || '').slice(0, 200),
    profileCompleted: Boolean(stu.profileCompleted),
  };
  return upsertFirestoreDoc(cfg, idToken, `students/${stu.id}`, payload, { hasCreatedAt: true });
}

export async function syncDormitoryToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  dorm: Dormitory
): Promise<boolean> {
  if (!isSafeFirestoreDocId(dorm.id)) return false;
  const payload: Record<string, unknown> = {
    id: dorm.id,
    name: dorm.name.slice(0, 120),
    code: dorm.code.slice(0, 20),
    category: dorm.category,
    status: dorm.status,
    imageUrl: (dorm.imageUrl || '').slice(0, 750000),
  };
  return upsertFirestoreDoc(cfg, idToken, `dormitories/${dorm.id}`, payload, { hasCreatedAt: true });
}

export async function syncFacilityReportToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  rep: FacilityReport
): Promise<boolean> {
  if (!isSafeFirestoreDocId(rep.id) || !isSafeFirestoreDocId(rep.roomId)) return false;
  const issueCombined = `${rep.itemName} || ${rep.description}`.slice(0, 500);
  const priority =
    rep.severity === 'BERAT' ? 'TINGGI' : rep.severity === 'SEDANG' ? 'SEDANG' : 'RENDAH';
  const payload: Record<string, unknown> = {
    id: rep.id,
    roomId: rep.roomId,
    roomNumber: (rep.roomNumber || '-').slice(0, 30),
    dormitoryName: `${rep.dormitoryId}|${rep.floorId}`.slice(0, 120),
    reportedBy: (rep.reportedBy || '-').slice(0, 150),
    issue: issueCombined.length >= 3 ? issueCombined : 'Kerusakan fasilitas',
    priority,
    status: rep.status,
    evidenceImageDataUrl:
      rep.evidenceImageDataUrl && rep.evidenceImageDataUrl.length <= 750000 ? rep.evidenceImageDataUrl : '',
    evidenceImageName: (rep.evidenceImageName || '').slice(0, 160),
  };
  return upsertFirestoreDoc(cfg, idToken, `facilityReports/${rep.id}`, payload, { hasCreatedAt: true });
}

export async function syncActivityToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  act: Activity
): Promise<boolean> {
  if (!isSafeFirestoreDocId(act.id)) return false;
  const payload: Record<string, unknown> = {
    id: act.id,
    title: act.title.slice(0, 180),
    categoryId: (act.categoryId || 'cat_other').slice(0, 128),
    categoryName: (act.description || '').slice(0, 120),
    date: act.date.slice(0, 20),
    startTime: act.startTime.slice(0, 10),
    endTime: act.endTime.slice(0, 10),
    location: (act.location || '').slice(0, 150),
    picName: (act.picName || '').slice(0, 150),
    targetAudience: (act.targetScope || 'SEMUA').slice(0, 60),
    mandatory: Boolean(act.mandatory),
    status: act.status,
  };
  return upsertFirestoreDoc(cfg, idToken, `activities/${act.id}`, payload, { hasCreatedAt: true });
}

export async function deleteActivityFromCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  activityId: string
): Promise<boolean> {
  if (!isSafeFirestoreDocId(activityId)) return false;
  return deleteFirestoreDoc(cfg, idToken, `activities/${activityId}`);
}

export async function syncPermissionToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  perm: PermissionRequest
): Promise<boolean> {
  if (!isSafeFirestoreDocId(perm.id) || !isSafeFirestoreDocId(perm.studentId)) return false;
  const safeUserId = isSafeFirestoreDocId(perm.userId) ? perm.userId : perm.studentId;
  const payload: Record<string, unknown> = {
    id: perm.id,
    code: (perm.code || '').slice(0, 40),
    studentId: perm.studentId,
    userId: safeUserId,
    studentName: (perm.studentName || '').slice(0, 150),
    nim: (perm.nim || '').slice(0, 40),
    dormitoryId: (perm.dormitoryId || '').slice(0, 128),
    floorId: (perm.floorId || '').slice(0, 128),
    type: (perm.type || 'Izin').slice(0, 80),
    reason: (perm.reason || 'Keperluan').padEnd(5, '.').slice(0, 600),
    destination: (perm.destination || '').slice(0, 200),
    contactDuringLeave: (perm.contactDuringLeave || '').slice(0, 40),
    startTime: (perm.startTime || new Date().toISOString()).slice(0, 40),
    endTime: (perm.endTime || new Date().toISOString()).slice(0, 40),
    status: perm.status,
  };
  return upsertFirestoreDoc(cfg, idToken, `permissionRequests/${perm.id}`, payload, { hasCreatedAt: true });
}

export async function syncEvaluationToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  ev: EvaluationRecord
): Promise<boolean> {
  if (!isSafeFirestoreDocId(ev.id) || !isSafeFirestoreDocId(ev.studentId)) return false;
  const safeUserId = isSafeFirestoreDocId(ev.userId) ? ev.userId : ev.studentId;
  const safePeriodId = isSafeFirestoreDocId(ev.periodId) ? ev.periodId : 'per_default';
  const payload: Record<string, unknown> = {
    id: ev.id,
    studentId: ev.studentId,
    userId: safeUserId,
    periodId: safePeriodId,
    periodName: (ev.periodName || '').slice(0, 100),
    status: ev.status,
    predicate: (ev.predicate || '').slice(0, 60),
    publicNote: (ev.publicNote || '').slice(0, 1000),
  };
  if (typeof ev.finalScore === 'number' && Number.isFinite(ev.finalScore)) {
    payload.finalScore = Math.max(0, Math.min(100, ev.finalScore));
  }
  return upsertFirestoreDoc(cfg, idToken, `evaluationRecords/${ev.id}`, payload, { hasCreatedAt: true });
}

export async function syncJournalToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  journal: CoachingJournal
): Promise<boolean> {
  if (!isSafeFirestoreDocId(journal.id)) return false;
  const safeStudentId = isSafeFirestoreDocId(journal.studentId) ? journal.studentId : 'general';
  const safeMentorId = isSafeFirestoreDocId(journal.authorId) ? journal.authorId : 'usr_super_admin';
  const payload: Record<string, unknown> = {
    id: journal.id,
    studentId: safeStudentId,
    studentName: (journal.studentName || '').slice(0, 150),
    dormitoryId: (journal.journalType || 'UMUM_KEGIATAN').slice(0, 128),
    floorId: (journal.floorId || '').slice(0, 128),
    date: (journal.date || new Date().toISOString().slice(0, 10)).slice(0, 20),
    topic: (journal.topic || 'Pembinaan').slice(0, 180),
    summary: (journal.observation || 'Catatan pembinaan').slice(0, 1200),
    followUpPlan: (journal.recommendation || '').slice(0, 600),
    mentorId: safeMentorId,
    mentorName: (journal.authorName || '').slice(0, 150),
  };
  return upsertFirestoreDoc(cfg, idToken, `coachingJournals/${journal.id}`, payload, { hasCreatedAt: true });
}

export async function syncLetterToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  letter: LetterRecord
): Promise<boolean> {
  if (!isSafeFirestoreDocId(letter.id)) return false;
  const payload: Record<string, unknown> = {
    id: letter.id,
    letterNumber: (letter.letterNumber || 'DRAFT').slice(0, 80),
    type: (letter.type || 'Surat Keterangan').slice(0, 100),
    studentId: (letter.requesterId || '').slice(0, 128),
    studentName: (letter.requesterName || '').slice(0, 150),
    nim: (letter.direction || 'KELUAR').slice(0, 40),
    purpose: (letter.subject || 'Keperluan administrasi').slice(0, 400),
    status: (letter.status || 'DIAJUKAN').slice(0, 40),
    verificationCode: (letter.approvedBy || '').slice(0, 80),
  };
  return upsertFirestoreDoc(cfg, idToken, `letters/${letter.id}`, payload, { hasCreatedAt: true });
}

export async function syncRegistrationToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  reg: AccountRegistrationRequest
): Promise<boolean> {
  if (!isSafeFirestoreDocId(reg.id)) return false;
  const payload: Record<string, unknown> = {
    id: reg.id,
    ticketCode: reg.ticketCode.slice(0, 40),
    fullName: reg.fullName.slice(0, 150),
    email: reg.email.slice(0, 200),
    nim: (reg.nim || '').slice(0, 40),
    nip: (reg.nip || '').slice(0, 40),
    phone: (reg.phone || '').slice(0, 30),
    gender: reg.gender,
    requestedRole: reg.requestedRole,
    status: reg.status,
  };
  return upsertFirestoreDoc(cfg, idToken, `registrationRequests/${reg.id}`, payload, { hasCreatedAt: true });
}

export async function syncAnnouncementToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  ann: Announcement,
  creatorUid: string
): Promise<boolean> {
  if (!isSafeFirestoreDocId(ann.id) || !isSafeFirestoreDocId(creatorUid)) return false;
  const payload: Record<string, unknown> = {
    id: ann.id,
    title: (ann.title || 'Pengumuman').slice(0, 200),
    content: (ann.content || 'Informasi resmi Ma’had.').slice(0, 3000),
    targetAudience: ann.targetAudience,
    isPublic: Boolean(ann.isPublic),
    createdBy: creatorUid,
  };
  return upsertFirestoreDoc(cfg, idToken, `announcements/${ann.id}`, payload, { hasCreatedAt: true });
}

// ============================================================================
// COLD-START HYDRATION (RESTORES ACCOUNTS, PHOTOS, PASSWORDS & COACHING DATA)
// ============================================================================
function reconstructUserFromCloud(
  docId: string,
  pub: Record<string, unknown>,
  priv: Record<string, unknown> | null
): { user: UserAccount; passwordRecord?: PasswordHashRecord } {
  const nowIso = new Date().toISOString();
  const id = typeof pub.id === 'string' && pub.id ? pub.id : docId;
  const uid = typeof pub.uid === 'string' && pub.uid ? pub.uid : docId;
  const email = typeof priv?.email === 'string' && priv.email ? priv.email : `${id}@simahad.internal`;
  const user: UserAccount = {
    id,
    uid,
    email,
    nim: typeof priv?.nim === 'string' && priv.nim ? priv.nim : undefined,
    nip: typeof priv?.nip === 'string' && priv.nip ? priv.nip : undefined,
    identityNumber: typeof priv?.identityNumber === 'string' && priv.identityNumber ? priv.identityNumber : undefined,
    identityType:
      typeof priv?.identityType === 'string' && priv.identityType
        ? (priv.identityType as UserAccount['identityType'])
        : undefined,
    employmentStatus:
      pub.employmentStatus === 'ASN' || pub.employmentStatus === 'NON_ASN' ? pub.employmentStatus : undefined,
    staffCategory:
      typeof pub.staffCategory === 'string' && pub.staffCategory
        ? (pub.staffCategory as UserAccount['staffCategory'])
        : undefined,
    fullName: typeof pub.fullName === 'string' && pub.fullName ? pub.fullName : 'Pengguna SIMA’HAD',
    gender: pub.gender === 'PUTRI' ? 'PUTRI' : 'PUTRA',
    phone: typeof priv?.phone === 'string' ? priv.phone : '',
    address: typeof priv?.address === 'string' && priv.address ? priv.address : undefined,
    positionUnit: typeof pub.positionUnit === 'string' && pub.positionUnit ? pub.positionUnit : undefined,
    bioNote: typeof priv?.bioNote === 'string' && priv.bioNote ? priv.bioNote : undefined,
    photoDataUrl:
      typeof priv?.photoDataUrl === 'string' && priv.photoDataUrl.startsWith('data:image/')
        ? priv.photoDataUrl
        : null,
    role: (pub.role as UserAccount['role']) || 'MAHASANTRI',
    roleLabel: typeof pub.roleLabel === 'string' && pub.roleLabel ? pub.roleLabel : String(pub.role || 'Pengguna'),
    status: (pub.status as UserAccount['status']) || 'ACTIVE',
    scopeDormitoryId:
      typeof pub.scopeDormitoryId === 'string' && pub.scopeDormitoryId ? pub.scopeDormitoryId : undefined,
    scopeFloorId: typeof pub.scopeFloorId === 'string' && pub.scopeFloorId ? pub.scopeFloorId : undefined,
    studentId: typeof pub.studentId === 'string' && pub.studentId ? pub.studentId : undefined,
    requiresProfileOnboarding:
      typeof pub.requiresProfileOnboarding === 'boolean' ? pub.requiresProfileOnboarding : undefined,
    lastLoginAt: typeof pub.lastLoginAt === 'string' && pub.lastLoginAt ? pub.lastLoginAt : undefined,
    createdAt: typeof pub.createdAt === 'string' ? pub.createdAt : nowIso,
    updatedAt: typeof pub.updatedAt === 'string' ? pub.updatedAt : nowIso,
  };

  let passwordRecord: PasswordHashRecord | undefined;
  if (
    typeof priv?.passwordSalt === 'string' &&
    priv.passwordSalt.length >= 16 &&
    typeof priv?.passwordHash === 'string' &&
    priv.passwordHash.length >= 64
  ) {
    passwordRecord = { salt: priv.passwordSalt, hash: priv.passwordHash };
  }

  return { user, passwordRecord };
}

/**
 * Cold-start recovery for ANY single non-admin user (Pengurus or Mahasantri) who logs in manually
 * before Super Admin has opened the server. Uses strictly owner-scoped GET on /users/{uid}.
 */
export async function hydrateSingleUserFromCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  firebaseUid: string
): Promise<{ user: UserAccount; passwordRecord?: PasswordHashRecord } | null> {
  if (!isSafeFirestoreDocId(firebaseUid)) return null;
  const pub = await getFirestoreDoc(cfg, idToken, `users/${firebaseUid}`);
  if (!pub) return null;
  const priv = await getFirestoreDoc(cfg, idToken, `users/${firebaseUid}/private/info`);
  return reconstructUserFromCloud(firebaseUid, pub, priv);
}

/**
 * Full cold-start recovery when Super Admin signs in (via Google or linked Email+Password).
 * Restores ALL accounts, profile photos, scrypt password hashes, students, dorm photos,
 * facility reports (with photos), activities, permissions, journals, evaluations, letters & announcements.
 */
export async function hydrateFullStateFromCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  dataset: SimahadDataset,
  userPasswordRecords: Map<string, PasswordHashRecord>,
  currentAdminPasscode: PasswordHashRecord | null,
  primarySuperAdminEmail?: string
): Promise<{
  hydratedUsers: number;
  hydratedStudents: number;
  hydratedReports: number;
  adminPasscodeRecord: PasswordHashRecord | null;
}> {
  let adminPasscodeRecord = currentAdminPasscode;
  let hydratedUsers = 0;
  let hydratedStudents = 0;
  let hydratedReports = 0;

  // 1. SystemMeta (data protection lock + demoSeeded + Super Admin bootstrap passcode hash)
  const meta = await getFirestoreDoc(cfg, idToken, 'systemMeta/state');
  if (meta) {
    if (typeof meta.demoSeeded === 'boolean') {
      dataset.demoSeeded = meta.demoSeeded;
    }
    if (typeof meta.locked === 'boolean') {
      const dp: DataProtectionState = {
        locked: meta.locked,
        lockedBy: typeof meta.lockedBy === 'string' ? meta.lockedBy : dataset.dataProtection?.lockedBy || 'Super Admin',
        lockedAt:
          typeof meta.lockedAt === 'string'
            ? meta.lockedAt
            : dataset.dataProtection?.lockedAt || new Date().toISOString(),
        note:
          dataset.dataProtection?.note ||
          'Akun Super Admin, seluruh akun terdaftar, data pembinaan, serta logo dan gambar website dikunci aman.',
      };
      dataset.dataProtection = dp;
    }
    if (
      !adminPasscodeRecord &&
      typeof meta.adminPasscodeSalt === 'string' &&
      meta.adminPasscodeSalt.length >= 16 &&
      typeof meta.adminPasscodeHash === 'string' &&
      meta.adminPasscodeHash.length >= 64
    ) {
      adminPasscodeRecord = {
        salt: meta.adminPasscodeSalt,
        hash: meta.adminPasscodeHash,
      };
    }
  }

  // 2. Users + Private Profile Info (including Profile Photos & Scrypt Password Hashes)
  const cloudUsers = await listFirestoreCollection(cfg, idToken, 'users');
  for (const item of cloudUsers) {
    const priv = await getFirestoreDoc(cfg, idToken, `users/${item.docId}/private/info`);
    const { user: cloudUser, passwordRecord } = reconstructUserFromCloud(item.docId, item.data, priv);

    const existingIdx = dataset.users.findIndex(
      (u) =>
        u.id === cloudUser.id ||
        u.uid === cloudUser.uid ||
        u.email.toLowerCase() === cloudUser.email.toLowerCase()
    );

    if (existingIdx >= 0) {
      const existing = dataset.users[existingIdx];
      dataset.users[existingIdx] = {
        ...existing,
        ...cloudUser,
        id: existing.id, // preserve stable internal ID (e.g. usr_super_admin)
        photoDataUrl: cloudUser.photoDataUrl || existing.photoDataUrl || null,
      };
      if (passwordRecord && !userPasswordRecords.has(existing.id)) {
        userPasswordRecords.set(existing.id, passwordRecord);
      }
    } else {
      dataset.users.push(cloudUser);
      if (passwordRecord) {
        userPasswordRecords.set(cloudUser.id, passwordRecord);
      }
    }
    hydratedUsers += 1;
  }
  dataset.users = deduplicateUsers(dataset.users, primarySuperAdminEmail);

  // 3. Dormitories (preserve custom uploaded dorm photos)
  const cloudDorms = await listFirestoreCollection(cfg, idToken, 'dormitories');
  for (const item of cloudDorms) {
    const existing = dataset.dormitories.find((d) => d.id === item.docId);
    if (existing) {
      if (typeof item.data.imageUrl === 'string' && item.data.imageUrl.trim()) {
        existing.imageUrl = normalizeDefaultDormitoryImageUrl(
          existing.id,
          existing.category,
          item.data.imageUrl
        );
      }
      if (item.data.status === 'AKTIF' || item.data.status === 'NONAKTIF') {
        existing.status = item.data.status;
      }
    }
  }

  // 4. Students
  const cloudStudents = await listFirestoreCollection(cfg, idToken, 'students');
  for (const item of cloudStudents) {
    const d = item.data;
    const nowIso = new Date().toISOString();
    const stu: Student = {
      id: item.docId,
      userId: typeof d.userId === 'string' ? d.userId : '',
      nim: typeof d.nim === 'string' ? d.nim : '',
      fullName: typeof d.fullName === 'string' ? d.fullName : 'Mahasantri',
      gender: d.gender === 'PUTRI' ? 'PUTRI' : 'PUTRA',
      birthPlaceDate: typeof d.birthPlaceDate === 'string' ? d.birthPlaceDate : '',
      facultyId: typeof d.facultyId === 'string' ? d.facultyId : 'fac_ftik',
      studyProgramId: typeof d.studyProgramId === 'string' ? d.studyProgramId : 'prodi_pai',
      cohort: typeof d.cohort === 'string' ? d.cohort : String(new Date().getFullYear()),
      phone: typeof d.phone === 'string' ? d.phone : '',
      email: typeof d.email === 'string' ? d.email : '',
      nik: typeof d.nik === 'string' ? d.nik : undefined,
      kipStatus: (d.kipStatus as Student['kipStatus']) || 'AKTIF_KIP',
      entryYear: typeof d.cohort === 'string' && d.cohort ? d.cohort : String(new Date().getFullYear()),
      coachingPeriod: dataset.institution.activePeriod,
      coachingStatus: (d.coachingStatus as Student['coachingStatus']) || 'AKTIF',
      dormitoryId: typeof d.dormitoryId === 'string' ? d.dormitoryId : '',
      floorId: typeof d.floorId === 'string' ? d.floorId : '',
      roomId: typeof d.roomId === 'string' ? d.roomId : '',
      mentorId: typeof d.mentorId === 'string' ? d.mentorId : '',
      floorLeaderId: typeof d.floorLeaderId === 'string' ? d.floorLeaderId : '',
      coachingGroupId: typeof d.floorId === 'string' && d.floorId ? `grp_${d.floorId}` : '',
      address: typeof d.address === 'string' ? d.address : '',
      city: typeof d.city === 'string' ? d.city : undefined,
      province: typeof d.province === 'string' ? d.province : 'Sulawesi Tenggara',
      fatherName: typeof d.fatherName === 'string' ? d.fatherName : undefined,
      motherName: typeof d.motherName === 'string' ? d.motherName : undefined,
      guardianName: typeof d.guardianName === 'string' ? d.guardianName : undefined,
      guardianPhone: typeof d.guardianPhone === 'string' ? d.guardianPhone : undefined,
      guardianContact: typeof d.guardianContact === 'string' ? d.guardianContact : '',
      emergencyContact: typeof d.emergencyContact === 'string' ? d.emergencyContact : '',
      profileCompleted: typeof d.profileCompleted === 'boolean' ? d.profileCompleted : true,
      createdAt: typeof d.createdAt === 'string' ? d.createdAt : nowIso,
      updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : nowIso,
    };
    const idx = dataset.students.findIndex((s) => s.id === stu.id || s.nim === stu.nim);
    if (idx >= 0) {
      dataset.students[idx] = { ...dataset.students[idx], ...stu };
    } else {
      dataset.students.push(stu);
    }
    hydratedStudents += 1;
  }

  // 5. Facility Reports (including uploaded evidence photos!)
  const cloudReports = await listFirestoreCollection(cfg, idToken, 'facilityReports');
  for (const item of cloudReports) {
    const d = item.data;
    const dormParts = typeof d.dormitoryName === 'string' ? d.dormitoryName.split('|') : [];
    const issueRaw = typeof d.issue === 'string' ? d.issue : 'Fasilitas || Kerusakan';
    const [parsedItemName, parsedDesc] = issueRaw.includes(' || ')
      ? issueRaw.split(' || ', 2)
      : [issueRaw.slice(0, 60), issueRaw];
    const severity: FacilityReport['severity'] =
      d.priority === 'TINGGI' ? 'BERAT' : d.priority === 'SEDANG' ? 'SEDANG' : 'RINGAN';
    const rep: FacilityReport = {
      id: item.docId,
      dormitoryId: dormParts[0] || 'dorm_putra',
      floorId: dormParts[1] || '',
      roomId: typeof d.roomId === 'string' ? d.roomId : '',
      roomNumber: typeof d.roomNumber === 'string' ? d.roomNumber : '-',
      itemName: parsedItemName || 'Fasilitas Kamar',
      description: parsedDesc || issueRaw,
      severity,
      status: (d.status as FacilityReport['status']) || 'DILAPORKAN',
      reportedBy: typeof d.reportedBy === 'string' ? d.reportedBy : '-',
      evidenceImageDataUrl:
        typeof d.evidenceImageDataUrl === 'string' && d.evidenceImageDataUrl.startsWith('data:image/')
          ? d.evidenceImageDataUrl
          : null,
      evidenceImageName: typeof d.evidenceImageName === 'string' && d.evidenceImageName ? d.evidenceImageName : null,
      createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
    };
    if (!dataset.facilityReports.some((r) => r.id === rep.id)) {
      dataset.facilityReports.unshift(rep);
    }
    hydratedReports += 1;
  }

  // 6. Activities
  const cloudActivities = await listFirestoreCollection(cfg, idToken, 'activities');
  for (const item of cloudActivities) {
    const d = item.data;
    if (!dataset.activities.some((a) => a.id === item.docId)) {
      const scopeRaw = typeof d.targetAudience === 'string' ? d.targetAudience : 'SEMUA';
      const targetScope: Activity['targetScope'] = ['SEMUA', 'PUTRA', 'PUTRI', 'LANTAI'].includes(scopeRaw)
        ? (scopeRaw as Activity['targetScope'])
        : 'SEMUA';
      dataset.activities.unshift({
        id: item.docId,
        title: typeof d.title === 'string' ? d.title : 'Kegiatan',
        categoryId: typeof d.categoryId === 'string' ? d.categoryId : 'cat_other',
        description: typeof d.categoryName === 'string' ? d.categoryName : '',
        date: typeof d.date === 'string' ? d.date : new Date().toISOString().slice(0, 10),
        startTime: typeof d.startTime === 'string' ? d.startTime : '08:00',
        endTime: typeof d.endTime === 'string' ? d.endTime : '09:30',
        location: typeof d.location === 'string' ? d.location : '',
        picName: typeof d.picName === 'string' ? d.picName : '',
        targetScope,
        mandatory: d.mandatory !== false,
        recurrence: 'TUNGGAL',
        attendanceMethod: 'QR_DINAMIS',
        status: (d.status as Activity['status']) || 'TERJADWAL',
        createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
      });
    }
  }

  // 7. Permission Requests
  const cloudPerms = await listFirestoreCollection(cfg, idToken, 'permissionRequests');
  for (const item of cloudPerms) {
    const d = item.data;
    if (!dataset.permissionRequests.some((p) => p.id === item.docId)) {
      dataset.permissionRequests.unshift({
        id: item.docId,
        code: typeof d.code === 'string' ? d.code : item.docId,
        studentId: typeof d.studentId === 'string' ? d.studentId : '',
        userId: typeof d.userId === 'string' ? d.userId : '',
        studentName: typeof d.studentName === 'string' ? d.studentName : '-',
        nim: typeof d.nim === 'string' ? d.nim : '',
        dormitoryId: typeof d.dormitoryId === 'string' ? d.dormitoryId : '',
        floorId: typeof d.floorId === 'string' ? d.floorId : '',
        type: typeof d.type === 'string' ? d.type : 'Izin Keluar Asrama',
        reason: typeof d.reason === 'string' ? d.reason : '',
        destination: typeof d.destination === 'string' ? d.destination : '',
        contactDuringLeave: typeof d.contactDuringLeave === 'string' ? d.contactDuringLeave : '',
        startTime: typeof d.startTime === 'string' ? d.startTime : new Date().toISOString(),
        endTime: typeof d.endTime === 'string' ? d.endTime : new Date().toISOString(),
        affectedActivityIds: [],
        status: (d.status as PermissionRequest['status']) || 'DIAJUKAN',
        requiresLeaderApproval: false,
        history: [],
        createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
        updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : new Date().toISOString(),
      });
    }
  }

  // 8. Coaching Journals
  const cloudJournals = await listFirestoreCollection(cfg, idToken, 'coachingJournals');
  for (const item of cloudJournals) {
    const d = item.data;
    if (!dataset.coachingJournals.some((j) => j.id === item.docId)) {
      const jType: CoachingJournal['journalType'] =
        d.dormitoryId === 'PENGASUHAN_INDIVIDUAL' ? 'PENGASUHAN_INDIVIDUAL' : 'UMUM_KEGIATAN';
      dataset.coachingJournals.unshift({
        id: item.docId,
        journalType: jType,
        confidential: jType === 'PENGASUHAN_INDIVIDUAL',
        date: typeof d.date === 'string' ? d.date : new Date().toISOString().slice(0, 10),
        coachingType: 'Pembinaan Harian',
        authorId: typeof d.mentorId === 'string' ? d.mentorId : 'usr_super_admin',
        authorName: typeof d.mentorName === 'string' ? d.mentorName : 'Pengasuh',
        authorRole: 'PENGASUH',
        floorId: typeof d.floorId === 'string' ? d.floorId : 'floor_putra_1',
        studentId: typeof d.studentId === 'string' && d.studentId !== 'general' ? d.studentId : undefined,
        studentName: typeof d.studentName === 'string' && d.studentName ? d.studentName : undefined,
        topic: typeof d.topic === 'string' ? d.topic : '',
        observation: typeof d.summary === 'string' ? d.summary : '',
        progressNote: '',
        obstacles: '-',
        recommendation: typeof d.followUpPlan === 'string' ? d.followUpPlan : '-',
        createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
      });
    }
  }

  // 9. Letters
  const cloudLetters = await listFirestoreCollection(cfg, idToken, 'letters');
  for (const item of cloudLetters) {
    const d = item.data;
    if (!dataset.letters.some((l) => l.id === item.docId)) {
      const dirRaw = typeof d.nim === 'string' ? d.nim : 'KELUAR';
      const direction: LetterRecord['direction'] = ['MASUK', 'KELUAR', 'PENGAJUAN_MAHASANTRI'].includes(dirRaw)
        ? (dirRaw as LetterRecord['direction'])
        : 'KELUAR';
      dataset.letters.unshift({
        id: item.docId,
        direction,
        letterNumber: typeof d.letterNumber === 'string' ? d.letterNumber : '-',
        type: typeof d.type === 'string' ? d.type : 'Surat Keterangan Tinggal di Asrama',
        subject: typeof d.purpose === 'string' ? d.purpose : '',
        requesterId: typeof d.studentId === 'string' && d.studentId ? d.studentId : undefined,
        requesterName: typeof d.studentName === 'string' && d.studentName ? d.studentName : 'Sistem',
        status: (d.status as LetterRecord['status']) || 'DIAJUKAN',
        approvedBy: typeof d.verificationCode === 'string' && d.verificationCode ? d.verificationCode : undefined,
        createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
      });
    }
  }

  // 10. Announcements
  const cloudAnnouncements = await listFirestoreCollection(cfg, idToken, 'announcements');
  for (const item of cloudAnnouncements) {
    const d = item.data;
    if (!dataset.announcements.some((a) => a.id === item.docId)) {
      dataset.announcements.unshift({
        id: item.docId,
        title: typeof d.title === 'string' ? d.title : 'Pengumuman',
        content: typeof d.content === 'string' ? d.content : '',
        category: 'UMUM',
        targetAudience: (d.targetAudience as Announcement['targetAudience']) || 'PUBLIK',
        isPublic: Boolean(d.isPublic),
        createdBy: typeof d.createdBy === 'string' ? d.createdBy : 'usr_super_admin',
        createdByName: 'Pengelola UPT. Ma’had',
        createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
      });
    }
  }

  // 11. Recompute accurate room occupancy counts
  const roomCounts = new Map<string, number>();
  for (const stu of dataset.students) {
    if (stu.roomId) {
      roomCounts.set(stu.roomId, (roomCounts.get(stu.roomId) ?? 0) + 1);
    }
  }
  for (const rm of dataset.rooms) {
    rm.occupiedCount = roomCounts.get(rm.id) ?? 0;
  }

  return {
    hydratedUsers,
    hydratedStudents,
    hydratedReports,
    adminPasscodeRecord,
  };
}

/**
 * Full cloud backup push (called by Super Admin or automatically after major admin state changes)
 */
export async function pushAllCoreRecordsToCloud(
  cfg: FirebaseRuntimeConfig,
  idToken: string,
  creatorUid: string,
  dataset: SimahadDataset,
  userPasswordRecords: Map<string, PasswordHashRecord>,
  adminPasscodeRecord: PasswordHashRecord | null
): Promise<{ syncedUsers: number; syncedStudents: number; syncedReports: number }> {
  await syncSystemMetaToCloud(cfg, idToken, dataset, adminPasscodeRecord);
  await syncInstitutionSettingsToCloud(cfg, idToken, dataset.institution);

  let syncedUsers = 0;
  for (const u of dataset.users) {
    const ok = await syncUserAccountToCloud(cfg, idToken, u, userPasswordRecords.get(u.id) || null);
    if (ok) syncedUsers += 1;
  }
  for (const d of dataset.dormitories) {
    await syncDormitoryToCloud(cfg, idToken, d);
  }
  let syncedStudents = 0;
  for (const s of dataset.students) {
    const ok = await syncStudentToCloud(cfg, idToken, s);
    if (ok) syncedStudents += 1;
  }
  let syncedReports = 0;
  for (const r of dataset.facilityReports.slice(0, 60)) {
    const ok = await syncFacilityReportToCloud(cfg, idToken, r);
    if (ok) syncedReports += 1;
  }
  for (const act of dataset.activities.slice(0, 60)) {
    await syncActivityToCloud(cfg, idToken, act);
  }
  for (const perm of dataset.permissionRequests.slice(0, 60)) {
    await syncPermissionToCloud(cfg, idToken, perm);
  }
  for (const ev of dataset.evaluationRecords.slice(0, 60)) {
    await syncEvaluationToCloud(cfg, idToken, ev);
  }
  for (const j of dataset.coachingJournals.slice(0, 60)) {
    await syncJournalToCloud(cfg, idToken, j);
  }
  for (const l of dataset.letters.slice(0, 60)) {
    await syncLetterToCloud(cfg, idToken, l);
  }
  for (const ann of dataset.announcements.slice(0, 30)) {
    await syncAnnouncementToCloud(cfg, idToken, ann, creatorUid);
  }
  return { syncedUsers, syncedStudents, syncedReports };
}
