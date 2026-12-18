import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createEmptyDataset, createSyntheticDemoDataset } from './server/demoSeed.ts';
import { CloudSnapshotService } from './server/cloudSnapshot.ts';
import { mergeSyntheticDemoData, purgeSyntheticDemoData } from './server/demoPurge.ts';
import {
  DEFAULT_DORM_PUTRA_IMAGE_URL,
  DEFAULT_DORM_PUTRI_IMAGE_URL,
} from './src/lib/mahadDormitoryCatalog.ts';
import { buildPublicDormitoryShowcase } from './src/lib/landingShowcase.ts';
import { applyFloorRoomEdit } from './src/lib/roomCatalogEdit.ts';
import { applyRoomInventory, normalizeInventoryInput } from './src/lib/roomInventory.ts';
import {
  MAINTENANCE_BLOCKED_PUBLIC_PATHS,
  MAINTENANCE_LOGIN_PATHS,
  buildMaintenanceErrorBody,
  buildMaintenanceState,
  pickNewerMaintenance,
  isBlockedByMaintenance,
  isMaintenanceActive,
  toPublicMaintenanceInfo,
} from './src/lib/maintenanceMode.ts';
import {
  approveGraduationSubmission,
  rejectGraduationSubmission,
  revertAlumniToActive,
  storeGraduationSubmission,
} from './src/lib/graduationVerification.ts';
import {
  applyStudentIdentityUpdate,
  checkEmailAvailable,
  checkNimAvailable,
  normalizeEmailInput,
  normalizeNimInput,
} from './src/lib/identityCorrection.ts';
import { buildPublicGovernanceDirectory, sanitizeMahadProfilePayload } from './src/lib/mahadProfile.ts';
import {
  getLocalStoreDiagnostics,
  hydrateInstitutionFromFirestore,
  loadPersistedStore,
  normalizePersistedPayload,
  savePersistedStore,
  verifyFirebaseIdToken,
  type LocalStoreWriteResult,
  type PasswordHashRecord,
  type PersistedStorePayload,
} from './server/store.ts';
import { buildStorageOverview } from './server/storageProfile.ts';
import { createGracefulShutdownController } from './server/gracefulShutdown.ts';
import {
  buildClearSessionCookieHeader,
  buildSessionSetCookieHeader,
  hasTrustedCsrfSignal,
  isMutatingHttpMethod,
  parseCookieHeader,
  SIMAHAD_SESSION_COOKIE,
} from './server/sessionCookie.ts';
import {
  deleteActivityFromCloud,
  deleteStudentFromCloud,
  deleteUserAccountFromCloud,
  hydrateFullStateFromCloud,
  hydrateSingleUserFromCloud,
  provisionFirebaseManualCredentials,
  pushAllCoreRecordsToCloud,
  signInFirebaseManualIdentifier,
  syncActivityToCloud,
  syncAnnouncementToCloud,
  syncDormitoryToCloud,
  syncEvaluationToCloud,
  syncFacilityReportToCloud,
  syncInstitutionSettingsToCloud,
  syncJournalToCloud,
  syncLetterToCloud,
  syncPermissionToCloud,
  syncRegistrationToCloud,
  syncStudentToCloud,
  syncSystemMetaToCloud,
  syncUserAccountToCloud,
  type FirebaseRuntimeConfig,
} from './server/firestoreCloud.ts';
import { canDeleteUserAccount, removeUserAccountFromDataset } from './server/userDeletion.ts';
import { findUserByVerifiedGoogleEmail } from './server/googleAuthMatch.ts';
import {
  findOccurrenceAttendance,
  getSessionClosedAtMs,
  MANUAL_EXCUSE_GRACE_MS,
  reconcileSessionAttendance,
} from './src/lib/attendanceReconcile.ts';
import {
  calculateWeightedEvaluation,
  canEditEvaluationRecord,
  canOpenQrSessionForFloor,
  canTransitionEvaluationStatus,
  canUnlockEvaluationRecord,
  canUserAccessStudent,
  formatDateTimeWita,
  sanitizePlainText,
  validateIndicatorWeights,
  validateRoomPlacement,
  validateStudentImportRows,
} from './src/lib/domainLogic.ts';
import {
  deriveFloorBoundQrToken,
  generateDynamicQrToken,
  QR_ROTATION_TTL_MS,
  validateQrAttendanceScan,
} from './src/lib/qrTokenEngine.ts';
import {
  ACTIVITY_RECURRENCES,
  computeActivityWindowWitaMs,
  doesActivityOccurOnDate,
  findOngoingActivityWindow,
  mergeDefaultActivityCategories,
  normalizeRecurrenceDays,
  reconcileEditedActivitySchedule,
  removeActivityFromDataset,
  syncScheduledActivitiesAndSessions,
  witaDateYmd,
} from './src/lib/activitySchedule.ts';
import {
  CHECK_IN_LATE_TOLERANCE_MS,
  LEAVE_REASON_LABELS,
  activityRequiresCheckIn,
  distanceMeters,
  ensureMudabbirCollections,
  findActiveLeave,
  findCheckIn,
  findCheckInWindow,
  isActivityForMudabbir,
  isValidLatitude,
  isValidLongitude,
  leaveApproverCategory,
  normalizeCheckInRadius,
  occurrenceWindow,
} from './src/lib/mudabbirCheckIn.ts';
import { buildGraduationOutputRecord, validateGraduationOutputInput } from './src/lib/alumniOutput.ts';
import { NightlyBackupService } from './server/nightlyBackup.ts';
import { NOTIFICATION_RETENTION_DAYS, pruneOldNotifications } from './server/retention.ts';
import { DEFAULT_ATTENDANCE_WINDOW_DAYS, splitAttendanceForState } from './src/lib/attendanceStats.ts';
import {
  isSeniorPengasuh,
  isSystemAdminRole,
  matchesLoginIdentifier,
  normalizeIdentityCode,
  validatePengurusAccountInput,
} from './src/lib/staffRoles.ts';
import {
  buildDefaultDataProtection,
  deduplicateUsers,
  enforceCoreProtectionInvariants,
  isDataProtectionLocked,
  isProtectedPrimarySuperAdmin,
  isSyntheticDemoUserId,
} from './src/lib/dataProtection.ts';
import { validateFacilityEvidenceImage, validatePermissionAttachment } from './src/lib/featureHelpers.ts';
import {
  canManageHalaqahGroup,
  canRecordHalaqahMeeting,
  clampScore,
  computeMutabaahScore,
  computeTahfidzFinalScore,
  gradeTahfidzScore,
  isMutabaahDateEditable,
  isValidIsoDate,
  normalizePrayerStatus,
  PRAYER_KEYS,
  todayWitaDate,
} from './src/lib/religiousCoaching.ts';
import { getSurah, validateAyahRange } from './src/lib/quranCatalog.ts';
import {
  allocatePermitNumber,
  allowedPermitActions,
  canManageLetterNumbering,
  canSignLetters,
  eligiblePermitReviewers,
  getOfficialLetterType,
  INCOMING_LETTER_TYPE,
  isValidManualLetterNumber,
  isValidSignatureImage,
  requiresPermitLetter,
  signerTitleFor,
  validatePermitNumberFormat,
  type PermitAction,
} from './src/lib/letterAdministration.ts';
import {
  buildParentLetterWaPlan,
  buildParentWaRecipientsFromStudent,
  lastPermitWaEvent,
  normalizeWhatsappNumber,
  permitWaRecipientIds,
  type ParentCoachingCategory,
  type ParentCoachingWaPlan,
  type PermitWaPlan,
} from './src/lib/whatsapp.ts';
import {
  validateParentWhatsappNumbers,
  validateStudentInterests,
} from './src/lib/studentCoachingHelpers.ts';
import {
  ACHIEVEMENT_LEVEL_OPTIONS,
  FINAL_EXAM_PASSING_SCORE,
  buildFinalExamScoreRecord,
  ensureFinalExamCollections,
  evaluateStudentFinalExam,
  findPrimaryMudir,
  formatAchievementLevel,
  generateTranscriptDocumentNumber,
  isMudirAccount,
  parseExamScoreInput,
  validateAchievementEvidenceAttachment,
} from './src/lib/finalExam.ts';
import type {
  AccountRegistrationRequest,
  Achievement,
  AchievementLevel,
  AchievementVerificationStatus,
  Activity,
  Announcement,
  AttendanceCorrection,
  AttendanceRecord,
  AttendanceSession,
  AuditLog,
  CoachingJournal,
  EvaluationStatus,
  FinalExamScoreRecord,
  FinalExamSubject,
  FinalExamTranscriptRequest,
  HalaqahAttendance,
  HalaqahGroup,
  HalaqahMeeting,
  MudirContactInfo,
  LanguageLevelAssignment,
  LanguageRecord,
  MutabaahEntry,
  MutabaahPrayerStatus,
  MudabbirCheckIn,
  MudabbirLeaveReason,
  MudabbirLeaveRequest,
  TahfidzRecord,
  LetterRecord,
  LetterSigner,
  NotificationItem,
  PasswordResetRequest,
  PermissionRequest,
  SignatureMode,
  SimahadDataset,
  Student,
  SystemRole,
  UserAccount,
} from './src/types/simahad.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV !== 'development' &&
    fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html')));

const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'susenlatu971@gmail.com';
const FIREBASE_CONFIG_META = (() => {
  let projectId = process.env.FIREBASE_PROJECT_ID || '';
  let databaseId = process.env.FIREBASE_DATABASE_ID || '';
  let apiKey = process.env.FIREBASE_API_KEY || '';
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
        apiKey?: string;
      };
      if (!projectId && cfg.projectId) projectId = cfg.projectId;
      if (!databaseId && cfg.firestoreDatabaseId) databaseId = cfg.firestoreDatabaseId;
      if (!apiKey && cfg.apiKey) apiKey = cfg.apiKey;
    }
  } catch {
    // fallback below
  }
  return {
    projectId: projectId || 'spherical-aquifer-0c9s2',
    databaseId: databaseId || 'ai-studio-baf72ae3-5ab4-403c-93af-7d630bd6f6f6',
    apiKey,
  };
})();
const FIREBASE_PROJECT_ID = FIREBASE_CONFIG_META.projectId;
const FIREBASE_DATABASE_ID = FIREBASE_CONFIG_META.databaseId;
const FIREBASE_RUNTIME_CONFIG: FirebaseRuntimeConfig = {
  projectId: FIREBASE_PROJECT_ID,
  firestoreDatabaseId: FIREBASE_DATABASE_ID,
  apiKey: FIREBASE_CONFIG_META.apiKey,
};

let fullCloudHydrated = false;

function extractFirebaseIdToken(req: Request): string | null {
  const raw = req.headers['x-firebase-id-token'];
  const token = Array.isArray(raw) ? raw[0] : raw;
  return typeof token === 'string' && token.trim().length > 20 ? token.trim() : null;
}

function runCloudSyncBg(task: () => Promise<unknown>): void {
  // Sinkronisasi lama per-data tidak diperlukan bila Penyimpanan Permanen aktif (dan memakan kuota yang sama).
  if (cloudStore.status.mode !== 'LOCAL_ONLY') return;
  void task().catch(() => {
    // Non-fatal background sync guard
  });
}

function hashPassword(password: string): PasswordHashRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password: string, record: PasswordHashRecord): boolean {
  const derived = crypto.scryptSync(password, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  return derived.length === stored.length && crypto.timingSafeEqual(derived, stored);
}

// Hydrate durable server state synchronously from local disk first so HTTP listener binds immediately
// without blocking Cloud Run startup probes. Cloud snapshot & institution branding hydrate asynchronously.
const cloudStore = new CloudSnapshotService({
  target: { projectId: FIREBASE_PROJECT_ID, databaseId: FIREBASE_DATABASE_ID },
});
const localPersisted = loadPersistedStore();
let bootHydrationSettled = false;
let bootHydrationPromise: Promise<void> | null = null;

// Di pengembangan (!IS_PROD), akun & data simulasi aktif secara bawaan agar semua portal dapat diuji
// (dapat dimatikan via SIMAHAD_DEMO_DATA=0). Di produksi, nonaktif kecuali SIMAHAD_DEMO_DATA=1.
const DEMO_DATA_ENABLED = IS_PROD
  ? process.env.SIMAHAD_DEMO_DATA === '1'
  : process.env.SIMAHAD_DEMO_DATA !== '0';

// Kunci penandatangan (tidak pernah ditulis di kode): dari env, atau dari data tersimpan agar
// sesi login dan QR presensi tetap berlaku setelah deploy ulang; dibuat acak pada pemakaian pertama.
const isHexSecret = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
/** Jumlah hari presensi terakhir yang dikirim lengkap ke browser (riwayat lama lewat /api/attendances). */
const ATTENDANCE_STATE_DAYS = Math.max(7, Number(process.env.ATTENDANCE_STATE_DAYS) || DEFAULT_ATTENDANCE_WINDOW_DAYS);

let QR_TOKEN_SECRET =
  process.env.QR_TOKEN_SECRET ||
  (isHexSecret(localPersisted?.serverSecrets?.qrToken) ? localPersisted!.serverSecrets!.qrToken : crypto.randomBytes(32).toString('hex'));
let SESSION_TOKEN_SECRET =
  process.env.SESSION_TOKEN_SECRET ||
  (isHexSecret(localPersisted?.serverSecrets?.sessionToken)
    ? localPersisted!.serverSecrets!.sessionToken
    : crypto.randomBytes(32).toString('hex'));

// First-run Super Admin bootstrap state (zero hardcoded passwords)
let adminPasscodeRecord: PasswordHashRecord | null =
  localPersisted?.adminPasscodeRecord ??
  (process.env.SUPER_ADMIN_BOOTSTRAP_PASSCODE
    ? hashPassword(process.env.SUPER_ADMIN_BOOTSTRAP_PASSCODE)
    : null);
const userPasswordRecords = new Map<string, PasswordHashRecord>(
  Object.entries(localPersisted?.userPasswordRecords ?? {})
);
const pendingRegistrationPasswords = new Map<string, PasswordHashRecord>(
  Object.entries(localPersisted?.pendingRegistrationPasswords ?? {})
);

// Stateless HMAC-SHA256 signed session tokens (serverless-safe across Netlify Functions instances)
// plus in-memory revocation set for explicit logout within warm containers.
interface SessionPayload {
  uid: string;
  mode: 'FIREBASE_GOOGLE' | 'BOOTSTRAP_DEV';
  iat: number;
  exp: number;
  jti: string;
}

const revokedSessionJtis = new Set<string>();

export function issueSessionToken(userId: string, authMode: 'FIREBASE_GOOGLE' | 'BOOTSTRAP_DEV'): string {
  const now = Date.now();
  const payload: SessionPayload = {
    uid: userId,
    mode: authMode,
    iat: now,
    exp: now + 8 * 60 * 60 * 1000,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_TOKEN_SECRET).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(
  token: string
): { userId: string; authMode: 'FIREBASE_GOOGLE' | 'BOOTSTRAP_DEV'; jti: string; expiresAt: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto.createHmac('sha256', SESSION_TOKEN_SECRET).update(payloadB64).digest('base64url');
  const providedBuf = Buffer.from(sigB64, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as Partial<SessionPayload>;
    if (
      typeof parsed.uid !== 'string' ||
      (parsed.mode !== 'FIREBASE_GOOGLE' && parsed.mode !== 'BOOTSTRAP_DEV') ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.jti !== 'string'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp || revokedSessionJtis.has(parsed.jti)) {
      return null;
    }
    return {
      userId: parsed.uid,
      authMode: parsed.mode,
      jti: parsed.jti,
      expiresAt: parsed.exp,
    };
  } catch {
    return null;
  }
}

// Sliding-window rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(keyPrefix: string, maxReq: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxReq) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan. Silakan tunggu beberapa saat sebelum mencoba kembali.',
      });
      return;
    }
    bucket.count += 1;
    next();
  };
}

// Server dataset hydrated from persistent local store (or deterministic demo seed on first run)
let dataset: SimahadDataset = enforceCoreProtectionInvariants(
  localPersisted?.dataset ?? (DEMO_DATA_ENABLED ? createSyntheticDemoDataset(QR_TOKEN_SECRET) : createEmptyDataset()),
  BOOTSTRAP_SUPER_ADMIN_EMAIL
);
dataset.activityCategories = mergeDefaultActivityCategories(dataset.activityCategories);
if (syncScheduledActivitiesAndSessions(dataset, QR_TOKEN_SECRET) && !cloudStore.blocksWrites) {
  // Persisted below on normal schedule
}

function buildPersistPayload() {
  return {
    dataset,
    adminPasscodeRecord,
    userPasswordRecords: Object.fromEntries(userPasswordRecords.entries()),
    pendingRegistrationPasswords: Object.fromEntries(pendingRegistrationPasswords.entries()),
    serverSecrets: { qrToken: QR_TOKEN_SECRET, sessionToken: SESSION_TOKEN_SECRET },
  };
}

/**
 * Berkas lokal ditulis paling lambat ±2 detik setelah perubahan pertama: banyak perubahan
 * berdekatan (mis. ratusan pindai QR saat presensi) digabung menjadi satu penulisan, sehingga
 * server tetap cepat walau data sudah besar. Disimpan juga segera saat server dimatikan.
 */
const LOCAL_PERSIST_DELAY_MS = 2000;
let localPersistTimer: NodeJS.Timeout | null = null;

let hasUnsavedLocalMutations = false;

function writeLocalStoreNow(): LocalStoreWriteResult {
  if (localPersistTimer) {
    clearTimeout(localPersistTimer);
    localPersistTimer = null;
  }
  const res = savePersistedStore(buildPersistPayload());
  if (res.ok) hasUnsavedLocalMutations = false;
  return res;
}

function persistAllState(immediate = false): void {
  enforceCoreProtectionInvariants(dataset, BOOTSTRAP_SUPER_ADMIN_EMAIL);
  hasUnsavedLocalMutations = true;
  if (immediate) {
    writeLocalStoreNow();
    cloudStore.schedule();
    if (cloudStore.enabled && !cloudStore.blocksWrites) {
      void cloudStore.saveNow();
    }
    return;
  }
  if (!localPersistTimer) {
    localPersistTimer = setTimeout(writeLocalStoreNow, LOCAL_PERSIST_DELAY_MS);
  }
  cloudStore.schedule();
}

/**
 * Mencocokkan ulang permohonan lupa sandi yang masih menunggu dengan daftar akun terbaru.
 * Pencocokan saat permohonan dikirim bisa gagal (data cloud belum selesai dimuat, atau
 * pendaftaran baru disetujui belakangan), dan akun yang tercocok bisa saja sudah dihapus.
 * Mengembalikan true bila ada permohonan yang berubah.
 */
function refreshPasswordResetMatches(): boolean {
  let changed = false;
  for (const r of dataset.passwordResetRequests) {
    if (r.status !== 'MENUNGGU_VERIFIKASI') continue;
    const current = r.matchedUserId ? dataset.users.find((u) => u.id === r.matchedUserId) : undefined;
    const user = current ?? dataset.users.find((u) => matchesLoginIdentifier(u, r.identifier));
    if (user?.id === r.matchedUserId && user?.fullName === r.matchedUserName && user?.roleLabel === r.matchedUserRole) continue;
    r.matchedUserId = user?.id;
    r.matchedUserName = user?.fullName;
    r.matchedUserRole = user?.roleLabel;
    changed = true;
  }
  return changed;
}

// Salinan cloud: savedAt diambil dari dokumen penunjuk, sehingga isi yang tidak berubah tidak ditulis ulang.
cloudStore.attach(() => ({ version: 2, ...buildPersistPayload() }));

/** Cadangan lengkap (format sama dengan "Unduh Backup JSON Lengkap"). */
function buildFullBackup(exportedBy: string, exportedAt = new Date().toISOString()) {
  return {
    format: 'SIMAHAD_BACKUP_V2',
    exportedAt,
    exportedBy,
    summary: {
      users: dataset.users.length,
      students: dataset.students.length,
      attendances: dataset.attendances.length,
      evaluations: dataset.evaluationRecords.length,
      journals: dataset.coachingJournals.length,
    },
    dataset,
    // Hash kata sandi (scrypt), agar akun berkata sandi tetap bisa masuk setelah dipulihkan.
    credentials: {
      userPasswordRecords: Object.fromEntries(userPasswordRecords.entries()),
      pendingRegistrationPasswords: Object.fromEntries(pendingRegistrationPasswords.entries()),
    },
  };
}

// Cadangan otomatis setiap malam ke folder cadangan kampus dan/atau Google Drive.
const nightlyBackup = new NightlyBackupService({
  statusFile: path.resolve(process.env.SIMAHAD_DATA_DIR || path.join(process.cwd(), 'data'), 'nightly-backup-status.json'),
  buildBackup: () => buildFullBackup('Cadangan otomatis server'),
  // Jangan pernah mencadangkan data kosong saat data cloud belum terbaca.
  isDataReady: () => !cloudStore.blocksWrites,
});

/** Hapus akun & data demo beserta kata sandinya; data nyata tetap utuh. */
function removeDemoData() {
  const result = purgeSyntheticDemoData(dataset, createSyntheticDemoDataset(QR_TOKEN_SECRET), createEmptyDataset());
  for (const id of result.removedUserIds) userPasswordRecords.delete(id);
  return result;
}

/** Pangkas notifikasi lebih dari 90 hari (data pembinaan tidak pernah dihapus otomatis). */
function applyRetention(): number {
  const { kept, removed } = pruneOldNotifications(dataset.notifications, Date.now());
  if (removed) dataset.notifications = kept;
  return removed;
}
let maintenanceInterval: NodeJS.Timeout | null = null;
let cloudBootRetryTimer: NodeJS.Timeout | null = null;
let activeHttpServer: http.Server | null = null;
let activeViteServer: { close: () => Promise<void> } | null = null;
{
  const removed = applyRetention();
  if (removed) {
    console.log(`[SIMA’HAD Store] ${removed} notifikasi lebih dari ${NOTIFICATION_RETENTION_DAYS} hari dipangkas.`);
    if (!cloudStore.blocksWrites) persistAllState();
  }
  maintenanceInterval = setInterval(() => {
    if (cloudStore.blocksWrites || shutdownController.isShuttingDown) return;
    const pruned = applyRetention();
    const synced = syncScheduledActivitiesAndSessions(dataset, QR_TOKEN_SECRET);
    if (pruned || synced) persistAllState();
  }, 30 * 1000);
  maintenanceInterval.unref();
}

function ensureDevSimulationIfUnseeded(): void {
  if (
    DEMO_DATA_ENABLED &&
    !dataset.demoSeeded &&
    !dataset.auditLogs.some((a) => a.action === 'RESET_DEMO_DATA') &&
    dataset.users.length <= 1 &&
    dataset.students.length === 0
  ) {
    const merged = mergeSyntheticDemoData(dataset, createSyntheticDemoDataset(QR_TOKEN_SECRET));
    dataset = enforceCoreProtectionInvariants(dataset, BOOTSTRAP_SUPER_ADMIN_EMAIL);
    console.log(
      `[SIMA’HAD Store] Mode simulasi pengembangan aktif (${merged.addedUsers} akun, ${merged.addedStudents} mahasantri contoh; logo & media lembaga dipertahankan).`
    );
    if (!cloudStore.blocksWrites) persistAllState();
  }
}

if (!DEMO_DATA_ENABLED) {
  const purged = removeDemoData();
  if (purged.removedUsers || purged.removedStudents || purged.removedRecords) {
    console.log(
      `[SIMA’HAD Store] Data demo dihapus: ${purged.removedUsers} akun, ${purged.removedStudents} mahasantri, ${purged.removedRecords} data terkait.`
    );
    persistAllState();
  }
} else {
  ensureDevSimulationIfUnseeded();
}

/** Ganti seluruh data di memori dengan payload yang dipulihkan (dipakai saat cloud baru terbaca). */
function applyPersistedPayload(p: PersistedStorePayload): void {
  if (!process.env.QR_TOKEN_SECRET && isHexSecret(p.serverSecrets?.qrToken)) {
    QR_TOKEN_SECRET = p.serverSecrets.qrToken;
  }
  if (!process.env.SESSION_TOKEN_SECRET && isHexSecret(p.serverSecrets?.sessionToken)) {
    SESSION_TOKEN_SECRET = p.serverSecrets.sessionToken;
  }
  dataset = enforceCoreProtectionInvariants(p.dataset, BOOTSTRAP_SUPER_ADMIN_EMAIL);
  if (p.adminPasscodeRecord) adminPasscodeRecord = p.adminPasscodeRecord;
  userPasswordRecords.clear();
  for (const [k, v] of Object.entries(p.userPasswordRecords ?? {})) userPasswordRecords.set(k, v);
  pendingRegistrationPasswords.clear();
  for (const [k, v] of Object.entries(p.pendingRegistrationPasswords ?? {})) pendingRegistrationPasswords.set(k, v);
  if (!DEMO_DATA_ENABLED) removeDemoData();
  else ensureDevSimulationIfUnseeded();
}

/**
 * Mode Pemeliharaan lintas salinan server: status juga disimpan sebagai catatan kecil di cloud
 * ("flag_maintenance") dan dibaca berkala, agar semua salinan server (instance Cloud Run) menahan
 * pengguna yang sama walau Super Admin menyalakannya di salinan lain.
 */
const MAINTENANCE_FLAG_DOC = 'maintenance';
const MAINTENANCE_SYNC_MS = 15_000;
let maintenanceSyncTimer: NodeJS.Timeout | null = null;
let maintenanceSyncInFlight: Promise<void> | null = null;
let maintenanceSyncedAt = 0;

function syncMaintenanceFromCloud(): Promise<void> {
  if (maintenanceSyncInFlight) return maintenanceSyncInFlight;
  maintenanceSyncInFlight = (async () => {
    try {
      const raw = await cloudStore.readFlag(MAINTENANCE_FLAG_DOC);
      if (typeof raw !== 'string') return;
      const next = pickNewerMaintenance(dataset.maintenance, JSON.parse(raw));
      if (next) {
        dataset.maintenance = next;
        console.log(`[SIMA’HAD] Status Mode Pemeliharaan diselaraskan dari cloud: ${next.active ? 'AKTIF' : 'NONAKTIF'}.`);
      }
    } catch {
      // isi catatan rusak/tidak terbaca: status lokal tetap dipakai
    } finally {
      maintenanceSyncedAt = Date.now();
      maintenanceSyncInFlight = null;
    }
  })();
  return maintenanceSyncInFlight;
}

/** Dipanggil oleh endpoint publik: selaraskan bila catatan terakhir dibaca lebih dari 15 detik lalu. */
function syncMaintenanceIfStale(): Promise<void> {
  if (Date.now() - maintenanceSyncedAt < MAINTENANCE_SYNC_MS) return Promise.resolve();
  return syncMaintenanceFromCloud();
}

function startMaintenanceSync(): void {
  if (maintenanceSyncTimer) return;
  void syncMaintenanceFromCloud();
  maintenanceSyncTimer = setInterval(() => {
    if (!shutdownController.isShuttingDown) void syncMaintenanceIfStale();
  }, MAINTENANCE_SYNC_MS);
  maintenanceSyncTimer.unref();
}

function publishMaintenanceToCloud(): void {
  if (!dataset.maintenance) return;
  void cloudStore.writeFlag(MAINTENANCE_FLAG_DOC, JSON.stringify(dataset.maintenance)).then((ok) => {
    if (ok) maintenanceSyncedAt = Date.now();
  });
}

/** Saat data cloud belum terbaca (mis. kuota habis), coba lagi berkala; perubahan ditolak sampai berhasil. */
function scheduleCloudBootRetry(): void {
  if (!cloudStore.blocksWrites || shutdownController.isShuttingDown) return;
  if (cloudBootRetryTimer) {
    clearTimeout(cloudBootRetryTimer);
    cloudBootRetryTimer = null;
  }
  cloudBootRetryTimer = setTimeout(async () => {
    cloudBootRetryTimer = null;
    if (shutdownController.isShuttingDown) return;
    const result = await cloudStore.retryBoot<PersistedStorePayload>();
    if (result === 'FAILED') {
      scheduleCloudBootRetry();
      return;
    }
    if (result) {
      const restored = normalizePersistedPayload({ ...result.payload, savedAt: result.savedAt });
      if (restored) applyPersistedPayload(restored);
    }
    fullCloudHydrated = true;
    persistAllState();
    console.log('[SIMA’HAD Store] Data cloud berhasil dibaca; perubahan data kembali diterima.');
  }, cloudStore.retryDelayMs());
  cloudBootRetryTimer.unref();
}

async function runBootHydration(): Promise<void> {
  try {
    const cloudPersisted = await cloudStore.loadAtBoot<PersistedStorePayload>();
    const cloudPayload = cloudPersisted
      ? normalizePersistedPayload({ ...cloudPersisted.payload, savedAt: cloudPersisted.savedAt })
      : null;
    const bootFromCloud =
      Boolean(cloudPayload) &&
      (!localPersisted || Date.parse(cloudPayload!.savedAt) >= Date.parse(localPersisted.savedAt || '1970-01-01'));
    if (bootFromCloud && cloudPayload) {
      applyPersistedPayload(cloudPayload);
    }
    fullCloudHydrated = cloudStore.status.mode !== 'LOCAL_ONLY';
    console.log(
      `[SIMA’HAD Store] Data awal: ${bootFromCloud ? 'salinan cloud' : localPersisted ? 'berkas lokal' : 'data awal baru (belum ada data tersimpan)'} · penyimpanan ${cloudStore.status.mode === 'CLOUD' ? 'permanen Cloud Firestore' : cloudStore.status.mode === 'UNAVAILABLE' ? 'cloud belum terbaca (perubahan ditolak sementara, dicoba ulang otomatis)' : 'lokal saja'}.`
    );
    if (cloudStore.enabled && !bootFromCloud && !cloudStore.blocksWrites) {
      cloudStore.schedule();
    }
    scheduleCloudBootRetry();
    startMaintenanceSync();
  } catch (err) {
    console.warn('[SIMA’HAD Store] Peringatan saat pemulihan cloud awal:', err instanceof Error ? err.message : err);
  }

  try {
    const hydrated = await hydrateInstitutionFromFirestore(
      FIREBASE_PROJECT_ID,
      FIREBASE_DATABASE_ID,
      dataset.institution
    );
    if (hydrated.merged) {
      dataset.institution = hydrated.institution;
      persistAllState();
      console.log('[SIMA’HAD Cloud] Identitas lembaga & gambar website dipulihkan dari Firebase Firestore.');
    }
  } catch {
    // Non-fatal offline boot fallback
  } finally {
    bootHydrationSettled = true;
    if (process.env.SIMAHAD_NO_LISTEN !== '1') {
      nightlyBackup.start();
    }
  }
}

// Graceful shutdown aman untuk Docker/Linux (SIGTERM/SIGINT):
// hentikan koneksi baru, tunggu request HTTP aktif selesai, hentikan timer background,
// simpan data terakhir ke disk, lalu flush Cloud Snapshot dalam batas stop_grace_period.
const SHUTDOWN_TIMEOUT_MS = Math.max(
  3000,
  Number(process.env.SIMAHAD_SHUTDOWN_TIMEOUT_MS) || 25_000
);

const shutdownController = createGracefulShutdownController({
  totalTimeoutMs: SHUTDOWN_TIMEOUT_MS,
  httpDrainTimeoutMs: Math.min(12_000, Math.floor(SHUTDOWN_TIMEOUT_MS * 0.5)),
  backgroundWaitTimeoutMs: Math.min(5_000, Math.floor(SHUTDOWN_TIMEOUT_MS * 0.25)),
  stopBackgroundSchedulers: () => {
    if (maintenanceInterval) {
      clearInterval(maintenanceInterval);
      maintenanceInterval = null;
    }
    if (cloudBootRetryTimer) {
      clearTimeout(cloudBootRetryTimer);
      cloudBootRetryTimer = null;
    }
    nightlyBackup.stop();
  },
  waitForBackgroundJobs: (timeoutMs) => nightlyBackup.waitForIdle(timeoutMs),
  drainHttpServer: (timeoutMs) => {
    const srv = activeHttpServer;
    if (!srv || !srv.listening) {
      return Promise.resolve({ drained: true, forcedConnections: 0 });
    }
    return new Promise((resolve) => {
      let finished = false;
      const finish = (drained: boolean, forcedConnections = 0) => {
        if (finished) return;
        finished = true;
        clearTimeout(drainTimer);
        resolve({ drained, forcedConnections });
      };
      const drainTimer = setTimeout(() => {
        let openCount = 0;
        srv.getConnections((_err, count) => {
          openCount = count || 0;
          srv.closeAllConnections?.();
          finish(false, openCount);
        });
      }, timeoutMs);
      drainTimer.unref?.();

      srv.close(() => finish(true, 0));
      // Tutup koneksi keep-alive idle segera agar request aktif saja yang ditunggu.
      srv.closeIdleConnections?.();
    });
  },
  persistLocalFinal: () => {
    if (!localPersistTimer && !hasUnsavedLocalMutations) {
      const diag = getLocalStoreDiagnostics();
      if (diag.storeExists) {
        return { ok: true };
      }
    }
    const res = writeLocalStoreNow();
    if (res.ok) hasUnsavedLocalMutations = false;
    return res;
  },
  flushCloudSnapshot: async () => {
    if (!cloudStore.enabled) return true;
    return cloudStore.flush();
  },
  closeExtraResources: async () => {
    if (activeViteServer) {
      await activeViteServer.close();
      activeViteServer = null;
    }
  },
  exit: (code) => process.exit(code),
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    void shutdownController.shutdown(signal);
  });
}

/**
 * Titik ceklok Mudabbir pada formulir kegiatan. Koordinat kosong = tidak wajib ceklok.
 * Mengembalikan pesan galat bila isian tidak valid.
 */
function applyActivityCheckInPoint(act: Activity, b: Record<string, unknown>, nowIso: string): string | null {
  const rawLat = b.checkInLat;
  const rawLng = b.checkInLng;
  const empty = (v: unknown) => v === undefined || v === null || v === '';
  if (empty(rawLat) && empty(rawLng)) {
    delete act.checkInLat;
    delete act.checkInLng;
    delete act.checkInRadiusM;
    delete act.checkInEnabledAt;
    return null;
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!isValidLatitude(lat) || !isValidLongitude(lng)) {
    return 'Titik lokasi ceklok tidak valid. Isi koordinat lintang dan bujur (contoh: -3.98, 122.51) atau kosongkan keduanya.';
  }
  const hadPoint = activityRequiresCheckIn(act);
  act.checkInLat = Math.round(lat * 1e6) / 1e6;
  act.checkInLng = Math.round(lng * 1e6) / 1e6;
  act.checkInRadiusM = normalizeCheckInRadius(b.checkInRadiusM);
  if (!hadPoint || !act.checkInEnabledAt) act.checkInEnabledAt = nowIso;
  return null;
}

/** Pesan penolakan bila Mudabbir belum ceklok pada pertemuan kegiatan yang sedang berlangsung. */
function mudabbirCheckInGateError(actor: UserAccount, activity: Activity, nowMs: number): string | null {
  if (actor.role !== 'MUDABBIR' || !activityRequiresCheckIn(activity)) return null;
  const win = findOngoingActivityWindow(activity, nowMs);
  if (!win) return null;
  if (findCheckIn(dataset.mudabbirCheckIns ?? [], actor.id, activity.id, witaDateYmd(win.startMs))) return null;
  return `Lakukan ceklok di lokasi kegiatan (${activity.location}) terlebih dahulu sebelum menerbitkan QR presensi.`;
}

/** Sesi yang QR-nya disembunyikan dari Mudabbir karena belum ceklok pada pertemuan kegiatan sesi itu. */
function sessionNeedsMudabbirCheckIn(user: UserAccount, sess: AttendanceSession): boolean {
  if (user.role !== 'MUDABBIR') return false;
  const activity = dataset.activities.find((a) => a.id === sess.activityId);
  if (!activity || !activityRequiresCheckIn(activity)) return false;
  const openedMs = Date.parse(sess.openedAt);
  const win = findOngoingActivityWindow(activity, Number.isFinite(openedMs) ? openedMs : Date.now());
  const occurrenceDate = win ? witaDateYmd(win.startMs) : witaDateYmd(Number.isFinite(openedMs) ? openedMs : Date.now());
  return !findCheckIn(dataset.mudabbirCheckIns ?? [], user.id, activity.id, occurrenceDate);
}

function appendAudit(actor: Pick<UserAccount, 'id' | 'fullName' | 'role'>, action: string, entity: string, summary: string, success = true): void {
  const log: AuditLog = {
    id: `aud_${crypto.randomBytes(6).toString('hex')}`,
    userId: actor.id,
    userName: actor.fullName,
    role: actor.role,
    action,
    entity,
    summary: sanitizePlainText(summary, 480),
    success,
    createdAt: new Date().toISOString(),
  };
  dataset.auditLogs.unshift(log);
  if (dataset.auditLogs.length > 500) {
    dataset.auditLogs.length = 500;
  }
}

const PARENT_WA_COACHING_ROLES: ReadonlySet<SystemRole> = new Set([
  'PENGASUH',
  'PIMPINAN',
]);

function buildParentCoachingWaPlan(
  actor: Pick<UserAccount, 'fullName' | 'role' | 'roleLabel'>,
  student: Student | undefined,
  category: ParentCoachingCategory,
  opts: { title: string; note: string; recommendation?: string; dateLabel?: string }
): ParentCoachingWaPlan | null {
  if (!student || !PARENT_WA_COACHING_ROLES.has(actor.role)) return null;
  return {
    category,
    studentId: student.id,
    studentName: student.fullName,
    nim: student.nim,
    actorName: actor.fullName,
    actorRoleLabel: actor.roleLabel,
    title: sanitizePlainText(opts.title, 180) || 'Catatan Pembinaan Mahasantri',
    note: sanitizePlainText(opts.note, 800) || '-',
    recommendation: opts.recommendation ? sanitizePlainText(opts.recommendation, 500) : undefined,
    dateLabel: opts.dateLabel || formatDateTimeWita(new Date().toISOString()),
    recipients: buildParentWaRecipientsFromStudent(student),
  };
}

interface AuthenticatedRequest extends Request {
  currentUser?: UserAccount;
  sessionToken?: string;
  sessionJti?: string;
  authMode?: 'FIREBASE_GOOGLE' | 'BOOTSTRAP_DEV';
}

function setSessionCookie(res: Response, token: string): void {
  res.append('Set-Cookie', buildSessionSetCookieHeader(token));
}

function clearSessionCookie(res: Response): void {
  res.append('Set-Cookie', buildClearSessionCookieHeader());
}

function extractRequestSessionToken(req: Request): { token: string; source: 'BEARER' | 'COOKIE' } | null {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, source: 'BEARER' };
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[SIMAHAD_SESSION_COOKIE];
  if (cookieToken) {
    return { token: cookieToken, source: 'COOKIE' };
  }
  return null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const extracted = extractRequestSessionToken(req);
  if (!extracted) {
    res.status(401).json({ error: 'Sesi autentikasi diperlukan. Silakan masuk terlebih dahulu.' });
    return;
  }
  if (extracted.source === 'COOKIE' && isMutatingHttpMethod(req.method) && !hasTrustedCsrfSignal(req.headers)) {
    res.status(403).json({ error: 'Permintaan ditolak karena validasi keamanan sesi (CSRF) tidak terpenuhi.' });
    return;
  }
  const session = verifySessionToken(extracted.token);
  if (!session) {
    if (extracted.source === 'COOKIE') {
      clearSessionCookie(res);
    }
    res.status(401).json({ error: 'Sesi Anda telah berakhir atau tidak valid. Silakan login kembali.' });
    return;
  }
  const user = dataset.users.find((u) => u.id === session.userId);
  if (!user || user.status !== 'ACTIVE') {
    if (extracted.source === 'COOKIE') {
      clearSessionCookie(res);
    }
    res.status(403).json({ error: 'Akun Anda tidak aktif atau telah dinonaktifkan oleh administrator.' });
    return;
  }
  // Mode Pemeliharaan: hanya Super Admin yang dilayani; sesi pengguna lain tetap disimpan
  // agar dapat langsung dipakai lagi setelah pemeliharaan selesai.
  if (isBlockedByMaintenance(dataset, user.role)) {
    res.status(503).json(buildMaintenanceErrorBody(dataset.maintenance));
    return;
  }
  req.currentUser = user;
  req.sessionToken = extracted.token;
  req.sessionJti = session.jti;
  req.authMode = session.authMode;
  next();
}

function requireRoles(...roles: SystemRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.currentUser || !roles.includes(req.currentUser.role)) {
      res.status(403).json({ error: 'Akses ditolak: peran Anda tidak memiliki kewenangan untuk aksi ini.' });
      return;
    }
    next();
  };
}

/**
 * Filters full dataset strictly according to the caller's role and assigned scope.
 * Never leaks other students' PII, confidential individual journals, unpublished evaluations, or admin audit logs.
 */
function buildScopedState(user: UserAccount): SimahadDataset {
  dataset.activityCategories = mergeDefaultActivityCategories(dataset.activityCategories);
  if (syncScheduledActivitiesAndSessions(dataset, QR_TOKEN_SECRET) && !cloudStore.blocksWrites) {
    persistAllState();
  }
  const isGlobalViewer = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR' || user.role === 'PIMPINAN';

  const visibleStudents = dataset.students.filter((stu) => canUserAccessStudent(user, stu));
  const visibleStudentIds = new Set(visibleStudents.map((s) => s.id));

  const visibleAttendances = isGlobalViewer
    ? dataset.attendances
    : dataset.attendances.filter((a) => visibleStudentIds.has(a.studentId));

  // Hanya presensi periode aktif yang dikirim ke browser; seluruh riwayat diringkas di attendanceStats.
  const attendanceSplit = splitAttendanceForState(
    visibleAttendances,
    Date.now(),
    ATTENDANCE_STATE_DAYS,
    new Set(dataset.attendanceSessions.filter((s) => s.status === 'OPEN').map((s) => s.id))
  );

  const visiblePermissions = isGlobalViewer
    ? dataset.permissionRequests
    : dataset.permissionRequests.filter((p) => visibleStudentIds.has(p.studentId));

  const visibleViolations =
    user.role === 'MAHASANTRI' || user.role === 'ALUMNI'
      ? dataset.violationRecords.filter((v) => visibleStudentIds.has(v.studentId))
      : isGlobalViewer
        ? dataset.violationRecords
        : dataset.violationRecords.filter((v) => visibleStudentIds.has(v.studentId));

  const visibleAchievements = isGlobalViewer
    ? dataset.achievements
    : dataset.achievements.filter((a) => visibleStudentIds.has(a.studentId));

  const visibleJournals = dataset.coachingJournals.filter((j) => {
    if (user.role === 'MAHASANTRI' || user.role === 'ALUMNI') return false;
    if (j.confidential) {
      return (
        user.role === 'SUPER_ADMIN' ||
        user.role === 'PIMPINAN' ||
        j.authorId === user.id ||
        (user.role === 'PENGASUH' && dataset.floors.find((f) => f.id === j.floorId)?.dormitoryId === user.scopeDormitoryId)
      );
    }
    if (isGlobalViewer) return true;
    if (user.role === 'PENGASUH') {
      return dataset.floors.find((f) => f.id === j.floorId)?.dormitoryId === user.scopeDormitoryId;
    }
    if (user.role === 'MUDABBIR') {
      return j.floorId === user.scopeFloorId;
    }
    return false;
  });

  const visibleEvaluations = dataset.evaluationRecords.filter((ev) => {
    if (user.role === 'MAHASANTRI' || user.role === 'ALUMNI') {
      return ev.studentId === user.studentId && ev.status === 'DIPUBLIKASIKAN';
    }
    if (isGlobalViewer) return true;
    return visibleStudentIds.has(ev.studentId);
  });

  ensureFinalExamCollections(dataset);
  const visibleFinalExamScores =
    user.role === 'MUDABBIR'
      ? []
      : dataset.finalExamScores.filter((rec) => {
          if (user.role === 'MAHASANTRI' || user.role === 'ALUMNI') {
            return rec.studentId === user.studentId;
          }
          if (isGlobalViewer) return true;
          return visibleStudentIds.has(rec.studentId);
        });

  const visibleFinalExamTranscriptRequests =
    user.role === 'MUDABBIR'
      ? []
      : dataset.finalExamTranscriptRequests.filter((reqItem) => {
          if (user.role === 'MAHASANTRI' || user.role === 'ALUMNI') {
            return reqItem.studentId === user.studentId;
          }
          if (isGlobalViewer) return true;
          return visibleStudentIds.has(reqItem.studentId);
        });

  // Keaktifan Mudabbir: Mudabbir hanya miliknya; Musyrif/Musyrifah sesuai putra/putri; Pengasuh, Pimpinan & Admin seluruhnya.
  const mudabbirRecordVisible = (rec: { userId: string; gender: UserAccount['gender'] }): boolean => {
    if (user.role === 'MUDABBIR') return rec.userId === user.id;
    if (user.role === 'PENGASUH') {
      if (user.staffCategory === 'MUSYRIF') return rec.gender === 'PUTRA';
      if (user.staffCategory === 'MUSYRIFAH') return rec.gender === 'PUTRI';
      return true;
    }
    return user.role === 'PIMPINAN' || user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR';
  };
  const visibleMudabbirCheckIns = (dataset.mudabbirCheckIns ?? []).filter(mudabbirRecordVisible);
  const visibleMudabbirLeaves = (dataset.mudabbirLeaveRequests ?? []).filter(mudabbirRecordVisible);

  const visibleSessions = dataset.attendanceSessions.filter((sess) => {
    // Pimpinan tidak menggunakan fitur QR Presensi
    if (user.role === 'PIMPINAN') return false;
    if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR' || user.role === 'PENGASUH') {
      return true;
    }
    if (user.role === 'MUDABBIR') {
      if (!user.scopeFloorId) return false;
      if (sess.scopeFloorId === user.scopeFloorId) return true;
      // Sesi seluruh mahasantri / seluruh asrama (mis. aktivasi jadwal otomatis) juga mencakup lantai binaan Mudabbir
      if (sess.scopeFloorId === 'ALL') {
        // Lantai tugas harus lantai yang benar-benar terdaftar, agar QR turunan dapat dipindai mahasantri lantai itu
        const mudabbirFloor = dataset.floors.find((f) => f.id === user.scopeFloorId);
        if (!mudabbirFloor) return false;
        return !sess.scopeDormitoryId || sess.scopeDormitoryId === 'ALL' || sess.scopeDormitoryId === mudabbirFloor.dormitoryId;
      }
      return false;
    }
    // Mahasantri should NEVER receive active raw QR tokens from state payload
    return false;
  });

  // For Mahasantri, expose only non-secret metadata of currently open sessions (their floor OR global/dormitory sessions)
  const studentOpenSessionMeta: AttendanceSession[] =
    user.role === 'MAHASANTRI'
      ? dataset.attendanceSessions
          .filter(
            (s) =>
              s.status === 'OPEN' &&
              (s.scopeFloorId === 'ALL'
                ? !s.scopeDormitoryId || s.scopeDormitoryId === 'ALL' || s.scopeDormitoryId === user.scopeDormitoryId
                : s.scopeFloorId === user.scopeFloorId)
          )
          .map((s) => ({
            ...s,
            activeToken: '',
            activeTokenId: '',
          }))
      : user.role === 'MUDABBIR'
        ? // QR sesi seluruh asrama di layar Mudabbir diganti token khusus lantai binaannya,
          // agar mahasantri lantai lain otomatis ditolak saat memindai.
          visibleSessions
            .map((s) =>
              s.scopeFloorId === 'ALL' && s.status === 'OPEN' && s.activeToken && user.scopeFloorId
                ? { ...s, activeToken: deriveFloorBoundQrToken(s, user.scopeFloorId, QR_TOKEN_SECRET) }
                : s
            )
            .map((s) =>
              s.status === 'OPEN' && sessionNeedsMudabbirCheckIn(user, s)
                ? { ...s, activeToken: '', activeTokenId: '', checkInRequired: true }
                : s
            )
        : visibleSessions;

  // Mahasantri / Alumni: pengajuannya sendiri + surat resmi terbit yang ditujukan kepadanya.
  const visibleLetters =
    user.role === 'MAHASANTRI' || user.role === 'ALUMNI'
      ? dataset.letters.filter(
          (l) =>
            l.requesterId === user.id ||
            (Boolean(user.studentId) &&
              l.studentId === user.studentId &&
              l.status === 'DITERBITKAN' &&
              Boolean(getOfficialLetterType(l.type)?.visibleToStudent))
        )
      : dataset.letters;

  // Gambar tanda tangan hanya dikirim ke pemiliknya; pengguna lain cukup tahu ada/tidaknya.
  const withoutSignature = (u: UserAccount): UserAccount => ({
    ...u,
    signatureDataUrl: u.id === user.id ? u.signatureDataUrl ?? null : undefined,
    hasSignature: Boolean(u.signatureDataUrl),
  });
  const canonicalUsers = deduplicateUsers(dataset.users, BOOTSTRAP_SUPER_ADMIN_EMAIL);
  const visibleUsers =
    user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR'
      ? canonicalUsers.map(withoutSignature)
      : canonicalUsers
          .filter((u) => u.id === user.id || u.role === 'PIMPINAN' || u.role === 'PENGASUH' || u.role === 'MUDABBIR')
          .map((u) => ({
            ...withoutSignature(u),
            phone: u.id === user.id ? u.phone : '',
          }));

  const visibleAuditLogs =
    user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR'
      ? dataset.auditLogs
      : [];

  const visibleNotifications = dataset.notifications.filter(
    (n) => n.userId === 'ALL' || n.userId === user.id
  );

  const visibleAnnouncements = dataset.announcements.filter((a) => {
    if (a.isPublic || a.targetAudience === 'SEMUA_PENGGUNA' || isGlobalViewer) return true;
    if (a.targetAudience === 'MAHASANTRI' && user.role === 'MAHASANTRI') return true;
    if (a.targetAudience === 'PUTRA' && user.gender === 'PUTRA') return true;
    if (a.targetAudience === 'PUTRI' && user.gender === 'PUTRI') return true;
    if (a.targetAudience === 'PENGASUH' && user.role === 'PENGASUH') return true;
    if (a.targetAudience === 'MUDABBIR' && user.role === 'MUDABBIR') return true;
    if (a.targetAudience === 'LANTAI_TERTENTU' && a.targetFloorId === user.scopeFloorId) return true;
    return false;
  });

  // Pembinaan Keagamaan: catatan per mahasantri mengikuti cakupan akses mahasantri yang sama.
  const visibleTahfidz = dataset.tahfidzRecords.filter((r) => visibleStudentIds.has(r.studentId));
  const visibleLanguageRecords = dataset.languageRecords.filter((r) => visibleStudentIds.has(r.studentId));
  const visibleLanguageLevels = dataset.languageLevels.filter((l) => visibleStudentIds.has(l.studentId));
  const visibleMutabaah = dataset.mutabaahEntries.filter((m) => visibleStudentIds.has(m.studentId));

  // Halaqah: Mahasantri / Alumni hanya melihat kelompoknya sendiri dan hanya catatan dirinya.
  const isStudentOrAlumni = user.role === 'MAHASANTRI' || user.role === 'ALUMNI';
  const visibleHalaqahGroups: HalaqahGroup[] = dataset.halaqahGroups
    .filter((g) => {
      if (isGlobalViewer) return true;
      if (isStudentOrAlumni) return g.members.some((m) => visibleStudentIds.has(m.studentId));
      if (g.teacherId === user.id) return true;
      if (user.role === 'PENGASUH') return !user.scopeDormitoryId || g.dormitoryId === user.scopeDormitoryId;
      return g.members.some((m) => visibleStudentIds.has(m.studentId));
    })
    .map((g) =>
      isStudentOrAlumni ? { ...g, members: g.members.filter((m) => visibleStudentIds.has(m.studentId)) } : g
    );
  const visibleHalaqahGroupIds = new Set(visibleHalaqahGroups.map((g) => g.id));
  const visibleHalaqahMeetings: HalaqahMeeting[] = dataset.halaqahMeetings
    .filter((m) => visibleHalaqahGroupIds.has(m.groupId))
    .map((m) =>
      isStudentOrAlumni ? { ...m, entries: m.entries.filter((e) => visibleStudentIds.has(e.studentId)) } : m
    );

  return {
    institution: dataset.institution,
    users: visibleUsers,
    faculties: dataset.faculties,
    studyPrograms: dataset.studyPrograms,
    dormitories: dataset.dormitories,
    floors: dataset.floors,
    rooms: dataset.rooms,
    roomTransfers: isGlobalViewer
      ? dataset.roomTransfers
      : dataset.roomTransfers.filter((t) => visibleStudentIds.has(t.studentId)),
    facilityReports: isGlobalViewer
      ? dataset.facilityReports
      : dataset.facilityReports.filter((r) => !user.scopeDormitoryId || r.dormitoryId === user.scopeDormitoryId),
    students: visibleStudents,
    activityCategories: dataset.activityCategories,
    activities: dataset.activities,
    attendanceSessions: studentOpenSessionMeta,
    attendances: attendanceSplit.recent,
    attendanceStats: attendanceSplit.stats,
    mudabbirCheckIns: visibleMudabbirCheckIns,
    mudabbirLeaveRequests: visibleMudabbirLeaves,
    attendanceCorrections:
      isStudentOrAlumni
        ? dataset.attendanceCorrections.filter((c) => visibleStudentIds.has(c.studentId))
        : dataset.attendanceCorrections,
    permissionRequests: visiblePermissions,
    disciplineRules: dataset.disciplineRules,
    violationRecords: visibleViolations,
    achievements: visibleAchievements,
    coachingJournals: visibleJournals,
    evaluationIndicators: dataset.evaluationIndicators,
    evaluationRecords: visibleEvaluations,
    finalExamSubjects: user.role === 'MUDABBIR' ? [] : dataset.finalExamSubjects,
    finalExamScores: visibleFinalExamScores,
    finalExamTranscriptRequests: visibleFinalExamTranscriptRequests,
    mudirContact: (() => {
      const mudir = findPrimaryMudir(canonicalUsers);
      if (!mudir) {
        return {
          name: dataset.institution.leaderName,
          title: dataset.institution.leaderTitle,
          nip: dataset.institution.leaderNip,
          phone: normalizeWhatsappNumber(dataset.institution.phone),
        } as MudirContactInfo;
      }
      return {
        userId: mudir.id,
        name: mudir.fullName,
        title: signerTitleFor(mudir, dataset.institution.unitName.replace(/^UPT\.\s*/i, '')),
        nip: mudir.nip || mudir.identityNumber || dataset.institution.leaderNip,
        phone: normalizeWhatsappNumber(mudir.phone),
        gender: mudir.gender ?? null,
      } as MudirContactInfo;
    })(),
    letters: visibleLetters,
    permitNumbering: dataset.permitNumbering,
    systemNotice: cloudStore.blocksWrites
      ? 'Data SIMA’HAD sedang dipulihkan dari penyimpanan cloud. Untuk sementara data belum tampil lengkap dan perubahan belum dapat disimpan. Silakan coba lagi beberapa saat lagi.'
      : null,
    announcements: visibleAnnouncements,
    notifications: visibleNotifications,
    registrationRequests:
      user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR' ? dataset.registrationRequests : [],
    passwordResetRequests:
      user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR'
        ? (refreshPasswordResetMatches() && persistAllState(), dataset.passwordResetRequests)
        : [],
    auditLogs: visibleAuditLogs,
    tahfidzRecords: visibleTahfidz,
    halaqahGroups: visibleHalaqahGroups,
    halaqahMeetings: visibleHalaqahMeetings,
    languageRecords: visibleLanguageRecords,
    languageLevels: visibleLanguageLevels,
    mutabaahEntries: visibleMutabaah,
    religiousSettings: dataset.religiousSettings,
    demoSeeded: dataset.demoSeeded,
    maintenance: user.role === 'SUPER_ADMIN' ? dataset.maintenance ?? null : null,
  };
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  // Pemulihan cadangan lengkap (berisi gambar) boleh lebih besar dari permintaan biasa.
  const jsonDefault = express.json({ limit: '8mb' });
  const jsonLarge = express.json({ limit: '64mb' });
  app.use((req, res, next) => (req.path === '/api/admin/restore-backup' ? jsonLarge : jsonDefault)(req, res, next));

  // Basic security headers compatible with AI Studio iframe
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Fast liveness health check endpoint (never waits on cloud I/O)
  app.get('/api/health', (_req, res) => {
    if (shutdownController.isShuttingDown) {
      res.setHeader('Connection', 'close');
      res.status(503).json({
        ok: false,
        status: 'SHUTTING_DOWN',
        storageMode: cloudStore.status.mode,
        bootHydrated: bootHydrationSettled,
      });
      return;
    }
    res.status(200).json({
      ok: true,
      status: 'UP',
      storageMode: cloudStore.status.mode,
      bootHydrated: bootHydrationSettled,
    });
  });

  // Tolak permintaan baru saat server dalam proses penghentian aman (graceful shutdown)
  app.use((_req, res, next) => {
    if (shutdownController.isShuttingDown) {
      res.setHeader('Connection', 'close');
      res.status(503).json({ error: 'Server SIMA’HAD sedang dalam proses penghentian aman. Silakan coba beberapa saat lagi.' });
      return;
    }
    next();
  });

  // Wait briefly for initial cloud hydration on non-health API calls so cold-start requests see latest state
  app.use('/api', async (req, _res, next) => {
    if (req.path === '/health' || req.path === '/public/overview') {
      next();
      return;
    }
    if (!bootHydrationSettled && bootHydrationPromise) {
      await Promise.race([
        bootHydrationPromise,
        new Promise<void>((resolve) => setTimeout(resolve, 5000)),
      ]);
    }
    next();
  });

  // Data cloud belum terbaca: tolak perubahan agar data di cloud tidak tertimpa data kosong.
  app.use('/api', (req, res, next) => {
    if (
      cloudStore.blocksWrites &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
      !req.path.startsWith('/auth/') &&
      req.path !== '/admin/storage-status/retry'
    ) {
      res.status(503).json({
        error: 'Data SIMA’HAD sedang dipulihkan dari penyimpanan cloud, sehingga perubahan belum dapat disimpan. Silakan coba lagi beberapa saat lagi.',
      });
      return;
    }
    next();
  });

  // Mode Pemeliharaan (khusus Super Admin): tutup pendaftaran & lupa sandi, dan
  // tolak login selain Super Admin. Permintaan lain yang memerlukan login ditahan di requireAuth.
  app.use('/api', (req, res, next) => {
    if (!isMaintenanceActive(dataset) || req.method !== 'POST') {
      next();
      return;
    }
    if (MAINTENANCE_BLOCKED_PUBLIC_PATHS.includes(req.path)) {
      res.status(503).json(buildMaintenanceErrorBody(dataset.maintenance));
      return;
    }
    if (MAINTENANCE_LOGIN_PATHS.includes(req.path)) {
      const originalJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        const payload = body as { token?: unknown; user?: UserAccount } | null;
        if (
          res.statusCode < 400 &&
          payload?.token &&
          payload.user &&
          isBlockedByMaintenance(dataset, payload.user.role)
        ) {
          // Batalkan sesi yang baru diterbitkan; Super Admin tetap dapat masuk.
          res.removeHeader('Set-Cookie');
          clearSessionCookie(res);
          appendAudit(
            payload.user,
            'LOGIN_DENIED_MAINTENANCE',
            'AUTH',
            `Login ditolak karena Mode Pemeliharaan aktif (${payload.user.roleLabel}).`,
            false
          );
          res.status(503);
          return originalJson(buildMaintenanceErrorBody(dataset.maintenance));
        }
        return originalJson(body);
      }) as typeof res.json;
    }
    next();
  });

  // Automatically flush mutated state to persistent disk store on successful API mutations
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.path !== '/auth/logout') {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 400) {
          persistAllState();
        }
      });
    }
    next();
  });

  // =========================================================================
  // PUBLIC ENDPOINTS (Zero PII, Zero Sensitive Statistics)
  // =========================================================================
  app.get('/api/public/overview', async (_req, res) => {
    await syncMaintenanceIfStale();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      institution: dataset.institution,
      publicAnnouncements: dataset.announcements.filter((a) => a.isPublic).slice(0, 6),
      publicDormitories: buildPublicDormitoryShowcase(dataset.dormitories, dataset.floors, dataset.rooms),
      publicGovernance: buildPublicGovernanceDirectory(
        dataset.institution,
        deduplicateUsers(dataset.users, BOOTSTRAP_SUPER_ADMIN_EMAIL),
        dataset.dormitories,
        dataset.floors
      ),
      faculties: dataset.faculties,
      studyPrograms: dataset.studyPrograms,
      bootstrapRequired: adminPasscodeRecord === null,
      demoSeeded: dataset.demoSeeded,
      isProduction: IS_PROD,
      timezone: 'Asia/Makassar',
      maintenance: toPublicMaintenanceInfo(dataset.maintenance),
    });
  });

  // Status Mode Pemeliharaan (ringan, tanpa data pribadi) untuk pemeriksaan berkala aplikasi.
  app.get('/api/public/maintenance', async (_req, res) => {
    await syncMaintenanceIfStale();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ maintenance: toPublicMaintenanceInfo(dataset.maintenance) });
  });

  // =========================================================================
  // AUTHENTICATION & FIRST-RUN SUPER ADMIN BOOTSTRAP
  // =========================================================================
  function getSimulationDirectory() {
    if (IS_PROD || !dataset.demoSeeded) return [];
    const putraStudent = dataset.students.find((s) => s.gender === 'PUTRA' && s.coachingStatus === 'AKTIF');
    const putriStudent = dataset.students.find((s) => s.gender === 'PUTRI' && s.coachingStatus === 'AKTIF');
    const putraStudentUser = putraStudent ? dataset.users.find((u) => u.studentId === putraStudent.id) : undefined;
    const putriStudentUser = putriStudent ? dataset.users.find((u) => u.studentId === putriStudent.id) : undefined;

    const putraRoom = dataset.rooms.find((r) => r.id === putraStudent?.roomId);
    const putriRoom = dataset.rooms.find((r) => r.id === putriStudent?.roomId);
    const putraFloor = dataset.floors.find((f) => f.id === putraStudent?.floorId);
    const putriFloor = dataset.floors.find((f) => f.id === putriStudent?.floorId);

    const findStaff = (id: string) => dataset.users.find((u) => u.id === id && u.status === 'ACTIVE');

    const staffEntry = (
      userId: string,
      portal: 'PIMPINAN' | 'PENGASUH' | 'MUDABBIR' | 'ADMIN',
      label: string,
      scope: string,
      fallbackFullName: string,
      fallbackIdentifier: string
    ) => {
      const acc = findStaff(userId);
      if (!acc) return null;
      const loginId = acc.nip || acc.identityNumber || acc.email || fallbackIdentifier;
      const altIdentifier = acc.email && loginId !== acc.email ? acc.email : undefined;
      return {
        portal,
        userId: acc.id,
        role: acc.role,
        label,
        fullName: acc.fullName || fallbackFullName,
        scope,
        identifier: loginId,
        ...(altIdentifier ? { altIdentifier } : {}),
      };
    };

    const items = [
      staffEntry(
        'usr_pimpinan_1',
        'PIMPINAN',
        'Kepala UPT. Ma’had Al-Jami’ah (Mudir)',
        'Executive Dashboard Seluruh Ma’had, Evaluasi & Tanda Tangan Surat',
        'Dr. Mudir Contoh, M.Ag.',
        'kepala.mahad@simahad.uinkendari.test'
      ),
      staffEntry(
        'usr_pimpinan_2',
        'PIMPINAN',
        'Sekretaris UPT. Ma’had Al-Jami’ah',
        'Executive Dashboard & Disposisi Persuratan',
        'Dr. Sekretaris Contoh, M.Pd.',
        'sekretaris.mahad@simahad.uinkendari.test'
      ),
      staffEntry(
        'usr_pengasuh_1',
        'PENGASUH',
        'Pengasuh Putra (ASN)',
        'Wilayah Ma’had Putra · Persetujuan Izin, Jurnal & Pembinaan Keagamaan',
        'Ust. Musyrif Contoh 1, M.Ag.',
        'musyrif.1@simahad.uinkendari.test'
      ),
      staffEntry(
        'usr_pengasuh_2',
        'PENGASUH',
        'Musyrif (Pengasuh Putra Non-ASN)',
        'Wilayah Ma’had Putra · Penguji Tahfidz & Halaqah Tahsin',
        'Ust. Musyrif Contoh 2, M.Ag.',
        'musyrif.2@simahad.uinkendari.test'
      ),
      staffEntry(
        'usr_pengasuh_3',
        'PENGASUH',
        'Pengasuh Putri (Non-ASN)',
        'Wilayah Ma’had Putri · Persetujuan Izin, Jurnal & Pembinaan Keagamaan',
        'Ustzh. Musyrifah Contoh 1, M.Pd.',
        'musyrifah.1@simahad.uinkendari.test'
      ),
      staffEntry(
        'usr_pengasuh_4',
        'PENGASUH',
        'Musyrifah (Pengasuh Putri)',
        'Wilayah Ma’had Putri · Penguji Tahfidz & Kajian Kitab',
        'Ustzh. Musyrifah Contoh 2, S.Pd.',
        'musyrifah.2@simahad.uinkendari.test'
      ),
      staffEntry(
        'usr_mudabbir_1',
        'MUDABBIR',
        'Mudabbir Lantai 1 Putra',
        'Ma’had Putra · Lantai 1 Putra (Kamar 1–13) · QR Presensi & Mufradat',
        'Mudabbir Contoh Lantai 1 Putra',
        'mudabbir.p1@simahad.uinkendari.test'
      ),
      staffEntry(
        'usr_mudabbir_4',
        'MUDABBIR',
        'Mudabbirah Lantai 1 Putri',
        'Ma’had Putri · Lantai 1 Putri (Kamar 103–118) · QR Presensi & Mufradat',
        'Mudabbirah Contoh Lantai 1 Putri',
        'mudabbirah.i1@simahad.uinkendari.test'
      ),
      staffEntry(
        'usr_mudabbir_7',
        'MUDABBIR',
        'Mudabbirah Lantai 4 Putri',
        'Ma’had Putri · Lantai 4 Putri (Kamar 403–413) · QR Presensi & Harian',
        'Mudabbirah Contoh Lantai 4 Putri',
        'mudabbirah.i4@simahad.uinkendari.test'
      ),
      putraStudentUser && putraStudentUser.status === 'ACTIVE'
        ? {
            portal: 'MAHASANTRI',
            userId: putraStudentUser.id,
            role: 'MAHASANTRI',
            label: 'Mahasantri Putra (KIP Kuliah)',
            fullName: putraStudentUser.fullName,
            scope: `Ma’had Putra · ${putraFloor?.name || 'Lantai 1 Putra'} · Kamar ${putraRoom?.roomNumber || '1'}`,
            identifier: putraStudentUser.nim || putraStudentUser.email,
            ...(putraStudentUser.nim && putraStudentUser.email ? { altIdentifier: putraStudentUser.email } : {}),
          }
        : null,
      putriStudentUser && putriStudentUser.status === 'ACTIVE'
        ? {
            portal: 'MAHASANTRI',
            userId: putriStudentUser.id,
            role: 'MAHASANTRI',
            label: 'Mahasantri Putri (KIP Kuliah)',
            fullName: putriStudentUser.fullName,
            scope: `Ma’had Putri · ${putriFloor?.name || 'Lantai 1 Putri'} · Kamar ${putriRoom?.roomNumber || '103'}`,
            identifier: putriStudentUser.nim || putriStudentUser.email,
            ...(putriStudentUser.nim && putriStudentUser.email ? { altIdentifier: putriStudentUser.email } : {}),
          }
        : null,
      (() => {
        const alumniUser = dataset.users.find((u) => u.role === 'ALUMNI' && u.status === 'ACTIVE');
        const alumniStudent = alumniUser
          ? dataset.students.find((s) => s.id === alumniUser.studentId || s.userId === alumniUser.id)
          : undefined;
        return alumniUser
          ? {
              portal: 'ALUMNI' as const,
              userId: alumniUser.id,
              role: 'ALUMNI',
              label: 'Alumni Ma’had (Baca-Saja)',
              fullName: alumniUser.fullName,
              scope: `Alumni Lulus ${alumniStudent?.graduationYear || '2025'} · Akses arsip output pembinaan & LHPM`,
              identifier: alumniUser.nim || alumniUser.email,
              ...(alumniUser.nim && alumniUser.email ? { altIdentifier: alumniUser.email } : {}),
            }
          : null;
      })(),
      staffEntry(
        'usr_admin_op',
        'ADMIN',
        'Administrator / Operator',
        'Operasional Master Data, Asrama, Kegiatan, Verifikasi Akun & Surat',
        'Operator Contoh, S.Kom.',
        'operator@simahad.uinkendari.test'
      ),
      staffEntry(
        'usr_super_admin',
        'ADMIN',
        'Super Admin',
        'Kendali Penuh Sistem, RBAC, Media Website & Backup/Restore',
        'Administrator Utama SIMA’HAD',
        BOOTSTRAP_SUPER_ADMIN_EMAIL
      ),
    ].filter((item): item is NonNullable<typeof item> => Boolean(item));

    const seenIds = new Set<string>();
    return items.filter((item) => {
      if (seenIds.has(item.userId)) return false;
      seenIds.add(item.userId);
      return dataset.users.some((u) => u.id === item.userId && u.status === 'ACTIVE');
    });
  }

  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const directory = getSimulationDirectory();
    res.json({
      bootstrapRequired: adminPasscodeRecord === null,
      simulationEnabled: !IS_PROD && dataset.demoSeeded,
      demoAccountsDirectory: directory,
    });
  });

  // Dev/Demo simulation login (strictly disabled in production or after demo dataset reset)
  app.post('/api/auth/demo-login', rateLimit('demo-login', 40, 15 * 60 * 1000), (req, res) => {
    if (IS_PROD || !dataset.demoSeeded) {
      res.status(403).json({
        error: 'Mode simulasi pengujian hanya tersedia pada lingkungan pengembangan dengan dataset demo aktif.',
      });
      return;
    }
    const userId = sanitizePlainText(req.body?.userId ?? '', 80);
    const allowed = getSimulationDirectory();
    if (!allowed.some((item) => item.userId === userId)) {
      res.status(400).json({ error: 'Akun simulasi tidak ditemukan dalam daftar pengujian.' });
      return;
    }
    const user = dataset.users.find((u) => u.id === userId);
    if (!user || user.status !== 'ACTIVE') {
      res.status(403).json({ error: 'Akun simulasi tidak aktif.' });
      return;
    }
    user.lastLoginAt = new Date().toISOString();
    const token = issueSessionToken(user.id, 'BOOTSTRAP_DEV');
    setSessionCookie(res, token);
    appendAudit(user, 'DEMO_SIMULATION_LOGIN', 'AUTH', `Masuk mode simulasi sebagai ${user.roleLabel} (${user.role}).`, true);
    res.json({ token, user, authMode: 'BOOTSTRAP_DEV' });
  });

  // One-time atomic bootstrap: Super Admin defines the initial secure password (no hardcoded default!)
  app.post('/api/auth/bootstrap', rateLimit('bootstrap', 10, 15 * 60 * 1000), async (req, res) => {
    if (adminPasscodeRecord !== null) {
      res.status(409).json({ error: 'Inisialisasi Super Admin sudah selesai dan terkunci.' });
      return;
    }
    const password = String(req.body?.password ?? '');
    const fullName = sanitizePlainText(req.body?.fullName || 'Administrator Utama SIMA’HAD', 120);
    if (password.length < 8) {
      res.status(400).json({ error: 'Kata sandi Super Admin minimal 8 karakter.' });
      return;
    }
    adminPasscodeRecord = hashPassword(password);
    const superAdmin = dataset.users.find((u) => u.role === 'SUPER_ADMIN');
    if (superAdmin) {
      superAdmin.fullName = fullName || superAdmin.fullName;
      superAdmin.lastLoginAt = new Date().toISOString();
      userPasswordRecords.set(superAdmin.id, adminPasscodeRecord);

      const provisioned = await provisionFirebaseManualCredentials(
        FIREBASE_RUNTIME_CONFIG,
        superAdmin,
        password
      ).catch(() => ({ uids: [] as string[], primaryUid: undefined, verifiedEmails: [] as string[] }));
      const fbToken = extractFirebaseIdToken(req);
      if (fbToken) {
        await syncSystemMetaToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, dataset, adminPasscodeRecord).catch(() => false);
        await syncUserAccountToCloud(
          FIREBASE_RUNTIME_CONFIG,
          fbToken,
          superAdmin,
          adminPasscodeRecord,
          provisioned.uids
        ).catch(() => false);
      }

      const token = issueSessionToken(superAdmin.id, 'BOOTSTRAP_DEV');
      setSessionCookie(res, token);
      appendAudit(superAdmin, 'SUPER_ADMIN_BOOTSTRAP', 'AUTH', 'Inisialisasi aman akun Super Admin pertama selesai.');
      persistAllState(true);
      res.json({
        token,
        user: superAdmin,
        authMode: 'BOOTSTRAP_DEV',
        ...(provisioned.verifiedEmails[0] ? { firebaseAuthEmail: provisioned.verifiedEmails[0] } : {}),
      });
      return;
    }
    res.status(500).json({ error: 'Entitas Super Admin tidak ditemukan.' });
  });

  // Unified Login (NIP, Nomor Identitas, NIM, or Email + Password). Portal selection NEVER alters user role.
  app.post('/api/auth/login', rateLimit('login', 20, 15 * 60 * 1000), async (req, res) => {
    const rawIdentifier = String(req.body?.identifier ?? '').trim();
    const identifier = rawIdentifier.toLowerCase();
    const normalizedId = normalizeIdentityCode(rawIdentifier);
    const password = String(req.body?.password ?? '');
    if (!identifier || !password) {
      res.status(400).json({ error: 'NIP / Nomor Identitas / NIM / Email dan kata sandi wajib diisi.' });
      return;
    }

    let user = dataset.users.find((u) => matchesLoginIdentifier(u, rawIdentifier));
    let localPasswordValid = false;
    if (user && user.status === 'ACTIVE') {
      const customRecord = userPasswordRecords.get(user.id);
      if (customRecord) {
        localPasswordValid = verifyPassword(password, customRecord);
      } else if (adminPasscodeRecord !== null && (user.role === 'SUPER_ADMIN' || dataset.demoSeeded)) {
        localPasswordValid = verifyPassword(password, adminPasscodeRecord);
      }
    }

    // Cold-start / Missing-record Cloud Recovery: if user is missing locally OR local password record is not yet present,
    // verify directly against Firebase Auth and restore account/data automatically.
    const hasStoredPasswordForUser = Boolean(
      user &&
        (userPasswordRecords.has(user.id) ||
          (adminPasscodeRecord !== null && (user.role === 'SUPER_ADMIN' || dataset.demoSeeded)))
    );
    if (!user || (!localPasswordValid && (!fullCloudHydrated || !hasStoredPasswordForUser))) {
      const fbSignIn = await signInFirebaseManualIdentifier(FIREBASE_RUNTIME_CONFIG, rawIdentifier, password);
      if (fbSignIn) {
        if (fbSignIn.emailVerified && fbSignIn.email === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
          const hydrated = await hydrateFullStateFromCloud(
            FIREBASE_RUNTIME_CONFIG,
            fbSignIn.idToken,
            dataset,
            userPasswordRecords,
            adminPasscodeRecord,
            BOOTSTRAP_SUPER_ADMIN_EMAIL
          );
          if (hydrated.adminPasscodeRecord) {
            adminPasscodeRecord = hydrated.adminPasscodeRecord;
          }
          fullCloudHydrated = true;
          const recoveredAdmin =
            dataset.users.find((u) => matchesLoginIdentifier(u, rawIdentifier)) ||
            dataset.users.find((u) => u.role === 'SUPER_ADMIN');
          if (recoveredAdmin && recoveredAdmin.status === 'ACTIVE') {
            if (!recoveredAdmin.uid || recoveredAdmin.uid === recoveredAdmin.id) {
              recoveredAdmin.uid = fbSignIn.uid;
            }
            const freshHash = hashPassword(password);
            userPasswordRecords.set(recoveredAdmin.id, freshHash);
            if (!adminPasscodeRecord) adminPasscodeRecord = freshHash;
            recoveredAdmin.lastLoginAt = new Date().toISOString();
            persistAllState(true);
            const token = issueSessionToken(recoveredAdmin.id, 'BOOTSTRAP_DEV');
            setSessionCookie(res, token);
            appendAudit(
              recoveredAdmin,
              'LOGIN_SUCCESS',
              'AUTH',
              `Login manual & pemulihan cloud berhasil sebagai ${recoveredAdmin.roleLabel} (${recoveredAdmin.role}).`,
              true
            );
            res.json({
              token,
              user: recoveredAdmin,
              authMode: 'BOOTSTRAP_DEV',
              firebaseAuthEmail: fbSignIn.email,
            });
            return;
          }
        } else {
          const restored = await hydrateSingleUserFromCloud(FIREBASE_RUNTIME_CONFIG, fbSignIn.idToken, fbSignIn.uid);
          if (restored && restored.user.status === 'ACTIVE') {
            const idx = dataset.users.findIndex(
              (u) =>
                u.id === restored.user.id ||
                u.uid === restored.user.uid ||
                u.email.toLowerCase() === restored.user.email.toLowerCase()
            );
            if (idx >= 0) {
              dataset.users[idx] = {
                ...dataset.users[idx],
                ...restored.user,
                id: dataset.users[idx].id,
                photoDataUrl: restored.user.photoDataUrl || dataset.users[idx].photoDataUrl || null,
              };
              user = dataset.users[idx];
            } else {
              dataset.users.push(restored.user);
              user = restored.user;
            }
            dataset.users = deduplicateUsers(dataset.users, BOOTSTRAP_SUPER_ADMIN_EMAIL);
            user = dataset.users.find((u) => u.id === user!.id) || user;
            userPasswordRecords.set(user.id, restored.passwordRecord ?? hashPassword(password));
            user.lastLoginAt = new Date().toISOString();
            persistAllState(true);
            const token = issueSessionToken(user.id, 'BOOTSTRAP_DEV');
            setSessionCookie(res, token);
            appendAudit(
              user,
              'LOGIN_SUCCESS',
              'AUTH',
              `Login manual & pemulihan profil cloud berhasil sebagai ${user.roleLabel} (${user.role}).`,
              true
            );
            res.json({
              token,
              user,
              authMode: 'BOOTSTRAP_DEV',
              firebaseAuthEmail: fbSignIn.email,
            });
            return;
          } else if (user && user.status === 'ACTIVE' && !hasStoredPasswordForUser) {
            if (!user.uid || user.uid === user.id) {
              user.uid = fbSignIn.uid;
            }
            userPasswordRecords.set(user.id, hashPassword(password));
            user.lastLoginAt = new Date().toISOString();
            persistAllState(true);
            const token = issueSessionToken(user.id, 'BOOTSTRAP_DEV');
            setSessionCookie(res, token);
            appendAudit(
              user,
              'LOGIN_SUCCESS',
              'AUTH',
              `Login manual via Firebase Auth berhasil sebagai ${user.roleLabel} (${user.role}).`,
              true
            );
            res.json({
              token,
              user,
              authMode: 'BOOTSTRAP_DEV',
              firebaseAuthEmail: fbSignIn.email,
            });
            return;
          }
        }
      }
    }

    if (!user) {
      const pendingReg = dataset.registrationRequests.find(
        (r) =>
          r.status === 'MENUNGGU_VERIFIKASI' &&
          (r.email.toLowerCase() === identifier ||
            (r.nim && normalizeIdentityCode(r.nim) === normalizedId) ||
            (r.nip && normalizeIdentityCode(r.nip) === normalizedId))
      );
      if (pendingReg) {
        res.status(403).json({
          error: `Pendaftaran akun Anda (${pendingReg.ticketCode}) sedang menunggu verifikasi Administrator UPT. Ma’had.`,
        });
        return;
      }
      const rejectedReg = dataset.registrationRequests.find(
        (r) =>
          r.status === 'DITOLAK' &&
          (r.email.toLowerCase() === identifier ||
            (r.nim && normalizeIdentityCode(r.nim) === normalizedId) ||
            (r.nip && normalizeIdentityCode(r.nip) === normalizedId))
      );
      if (rejectedReg) {
        res.status(403).json({
          error: `Pendaftaran akun Anda (${rejectedReg.ticketCode}) ditolak oleh Administrator UPT. Ma’had${rejectedReg.reviewNote ? `: ${rejectedReg.reviewNote}` : '.'}`,
        });
        return;
      }
      if (adminPasscodeRecord === null && userPasswordRecords.size === 0) {
        res.status(412).json({
          error: 'Akun atau kata sandi manual belum diinisialisasi pada sesi server ini. Silakan klik "Atur Sandi Awal" untuk Super Admin atau masuk dengan Google.',
        });
        return;
      }
      res.status(401).json({
        error: 'Kredensial tidak valid. Periksa kembali NIP / Nomor Identitas / NIM / Email dan kata sandi Anda.',
      });
      return;
    }
    if (user.status !== 'ACTIVE') {
      appendAudit(user, 'LOGIN_DENIED_INACTIVE', 'AUTH', `Percobaan login akun nonaktif (${user.email}).`, false);
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi Administrator UPT. Ma’had.' });
      return;
    }

    const customRecord = userPasswordRecords.get(user.id);
    if (!customRecord && adminPasscodeRecord === null) {
      res.status(412).json({
        error: 'Kata sandi manual untuk akun ini belum ditetapkan. Klik "Atur Sandi Awal" di bawah formulir untuk menetapkan kata sandi manual.',
      });
      return;
    }
    if (!customRecord && user.role !== 'SUPER_ADMIN' && !dataset.demoSeeded) {
      res.status(401).json({
        error: 'Kata sandi akun belum ditetapkan. Gunakan menu Lupa Sandi atau hubungi Administrator UPT. Ma’had.',
      });
      return;
    }
    const valid = localPasswordValid;

    if (!valid) {
      appendAudit(user, 'LOGIN_FAILED', 'AUTH', `Percobaan kata sandi salah untuk ${user.nip || user.identityNumber || user.email}.`, false);
      res.status(401).json({
        error: 'Kredensial tidak valid. Periksa kembali NIP / Nomor Identitas / NIM / Email dan kata sandi Anda.',
      });
      return;
    }

    user.lastLoginAt = new Date().toISOString();
    const token = issueSessionToken(user.id, 'BOOTSTRAP_DEV');
    setSessionCookie(res, token);
    appendAudit(user, 'LOGIN_SUCCESS', 'AUTH', `Login berhasil sebagai ${user.roleLabel} (${user.role}).`, true);
    res.json({
      token,
      user,
      authMode: 'BOOTSTRAP_DEV',
    });
  });

  // Public Account Registration (Routes automatically to Admin verification queue; never activates immediately)
  app.post('/api/auth/register', rateLimit('register', 10, 15 * 60 * 1000), (req, res) => {
    const body = req.body ?? {};
    const fullName = sanitizePlainText(body.fullName ?? '', 120);
    const email = sanitizePlainText(body.email ?? '', 120).toLowerCase();
    const nim = sanitizePlainText(body.nim ?? '', 30);
    const rawNipInput = sanitizePlainText(body.nip ?? '', 40);
    const nipDigitsOnly = rawNipInput.replace(/[\s\-./]+/g, '');
    const nip = /^\d{6,}$/.test(nipDigitsOnly) ? nipDigitsOnly : rawNipInput;
    const phone = sanitizePlainText(body.phone ?? '', 30);
    const gender = body.gender === 'PUTRI' ? 'PUTRI' : 'PUTRA';
    const requestedRole = ['MAHASANTRI', 'MUDABBIR', 'PENGASUH', 'PIMPINAN'].includes(body.requestedRole)
      ? (body.requestedRole as 'MAHASANTRI' | 'MUDABBIR' | 'PENGASUH' | 'PIMPINAN')
      : 'MAHASANTRI';
    const facultyId = sanitizePlainText(body.facultyId ?? '', 40);
    const studyProgramId = sanitizePlainText(body.studyProgramId ?? '', 40);
    const note = sanitizePlainText(body.note ?? '', 250);
    const password = String(body.password ?? '');
    const kipStatus = body.kipStatus === 'AKTIF_KIP' || body.kipStatus === 'NON_KIP' ? body.kipStatus : undefined;

    if (fullName.length < 3 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Nama lengkap (min. 3 karakter) dan alamat email valid wajib diisi.' });
      return;
    }
    if (phone.length < 8) {
      res.status(400).json({ error: 'Nomor HP / WhatsApp aktif minimal 8 digit.' });
      return;
    }
    const usesNim = requestedRole === 'MAHASANTRI' || requestedRole === 'MUDABBIR';
    if (usesNim && nim.length < 6) {
      res.status(400).json({ error: 'NIM wajib diisi (minimal 6 karakter) untuk pendaftaran Mahasantri atau Mudabbir/Mudabbirah.' });
      return;
    }
    if (requestedRole === 'PIMPINAN' && nip.replace(/[^0-9]/g, '').length < 8) {
      res.status(400).json({ error: 'NIP wajib diisi (minimal 8 digit angka) untuk pendaftaran akun Pimpinan.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Kata sandi akun minimal 8 karakter.' });
      return;
    }
    if (requestedRole === 'MAHASANTRI' && !kipStatus) {
      res.status(400).json({ error: 'Pilih status beasiswa: Penerima KIP Kuliah atau Non KIP.' });
      return;
    }

    const emailTaken =
      dataset.users.some((u) => u.email.toLowerCase() === email) ||
      dataset.registrationRequests.some((r) => r.status === 'MENUNGGU_VERIFIKASI' && r.email.toLowerCase() === email);
    if (emailTaken) {
      res.status(409).json({ error: 'Email tersebut sudah terdaftar atau sedang menunggu verifikasi admin.' });
      return;
    }
    if (nim && usesNim) {
      const nimTaken =
        dataset.users.some((u) => u.nim && u.nim.toLowerCase() === nim.toLowerCase()) ||
        dataset.registrationRequests.some(
          (r) => r.status === 'MENUNGGU_VERIFIKASI' && r.nim && r.nim.toLowerCase() === nim.toLowerCase()
        );
      if (nimTaken) {
        res.status(409).json({ error: 'NIM tersebut sudah terdaftar atau sedang menunggu verifikasi admin.' });
        return;
      }
    }
    if (nip && !usesNim) {
      const normNip = normalizeIdentityCode(nip);
      const nipTaken =
        dataset.users.some((u) => u.nip && normalizeIdentityCode(u.nip) === normNip) ||
        dataset.registrationRequests.some(
          (r) => r.status === 'MENUNGGU_VERIFIKASI' && r.nip && normalizeIdentityCode(r.nip) === normNip
        );
      if (nipTaken) {
        res.status(409).json({ error: 'NIP tersebut sudah terdaftar atau sedang menunggu verifikasi admin.' });
        return;
      }
    }

    const reqId = `reg_${crypto.randomBytes(6).toString('hex')}`;
    const ticketCode = `REG-${new Date().getFullYear()}-${String(dataset.registrationRequests.length + 1).padStart(3, '0')}`;
    const nowIso = new Date().toISOString();

    const registration: AccountRegistrationRequest = {
      id: reqId,
      ticketCode,
      fullName,
      email,
      nim: usesNim ? nim : undefined,
      nip: !usesNim ? nip || undefined : undefined,
      phone,
      gender,
      requestedRole,
      facultyId: requestedRole === 'MAHASANTRI' ? facultyId || dataset.faculties[0]?.id : undefined,
      studyProgramId: requestedRole === 'MAHASANTRI' ? studyProgramId || dataset.studyPrograms[0]?.id : undefined,
      kipStatus: requestedRole === 'MAHASANTRI' ? kipStatus : undefined,
      note: note || undefined,
      status: 'MENUNGGU_VERIFIKASI',
      createdAt: nowIso,
    };

    // Hash password with scrypt immediately; never store plaintext
    pendingRegistrationPasswords.set(reqId, hashPassword(password));
    dataset.registrationRequests.unshift(registration);

    // Notify all Super Admin & Admin Operator accounts automatically
    const adminUsers = dataset.users.filter((u) => u.role === 'SUPER_ADMIN' || u.role === 'ADMIN_OPERATOR');
    for (const adm of adminUsers) {
      dataset.notifications.unshift({
        id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
        userId: adm.id,
        title: `Verifikasi Pendaftaran Akun Baru (${ticketCode})`,
        message: `${fullName} mendaftar sebagai ${requestedRole} (${nip || nim || email}). Buka menu Verifikasi Akun untuk memproses.`,
        type: 'TINDAK_LANJUT',
        read: false,
        createdAt: nowIso,
      });
    }

    dataset.auditLogs.unshift({
      id: `aud_${crypto.randomBytes(6).toString('hex')}`,
      userId: 'public_applicant',
      userName: fullName,
      role: requestedRole,
      action: 'ACCOUNT_REGISTRATION_SUBMITTED',
      entity: 'REGISTRATION',
      summary: `Pendaftaran akun baru ${ticketCode} (${fullName} · ${requestedRole}) masuk ke antrean verifikasi Admin.`,
      success: true,
      createdAt: nowIso,
    });

    persistAllState(true);
    res.status(201).json({
      ok: true,
      ticketCode,
      message: `Permohonan pendaftaran akun (${ticketCode}) berhasil dikirim dan telah masuk ke antrean verifikasi Administrator UPT. Ma’had.`,
    });
  });

  // Public Forgot Password Request (Non-enumerating; routes to Admin verification queue)
  app.post('/api/auth/forgot-password', rateLimit('forgot-password', 10, 15 * 60 * 1000), (req, res) => {
    const body = req.body ?? {};
    const identifier = sanitizePlainText(body.identifier ?? '', 120);
    const contactPhone = sanitizePlainText(body.contactPhone ?? '', 30);
    const reason = sanitizePlainText(body.reason ?? '', 240);

    if (identifier.length < 4) {
      res.status(400).json({ error: 'Masukkan NIP, Nomor Identitas, NIM, atau alamat Email terdaftar Anda.' });
      return;
    }

    const matched = dataset.users.find((u) => matchesLoginIdentifier(u, identifier));

    const nowIso = new Date().toISOString();
    const ticketCode = `RST-${new Date().getFullYear()}-${String(dataset.passwordResetRequests.length + 1).padStart(3, '0')}`;
    const resetReq: PasswordResetRequest = {
      id: `rst_${crypto.randomBytes(6).toString('hex')}`,
      ticketCode,
      identifier,
      matchedUserId: matched?.id,
      matchedUserName: matched?.fullName,
      matchedUserRole: matched?.roleLabel,
      contactPhone: contactPhone || undefined,
      reason: reason || 'Lupa kata sandi akun SIMA’HAD',
      status: 'MENUNGGU_VERIFIKASI',
      createdAt: nowIso,
    };
    dataset.passwordResetRequests.unshift(resetReq);

    const adminUsers = dataset.users.filter((u) => u.role === 'SUPER_ADMIN' || u.role === 'ADMIN_OPERATOR');
    for (const adm of adminUsers) {
      dataset.notifications.unshift({
        id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
        userId: adm.id,
        title: `Permohonan Reset Kata Sandi (${ticketCode})`,
        message: `Permohonan reset sandi untuk identitas "${identifier}"${matched ? ` (${matched.fullName})` : ''}. Proses melalui menu Verifikasi Akun.`,
        type: 'TINDAK_LANJUT',
        read: false,
        createdAt: nowIso,
      });
    }

    dataset.auditLogs.unshift({
      id: `aud_${crypto.randomBytes(6).toString('hex')}`,
      userId: matched?.id || 'public_reset',
      userName: matched?.fullName || identifier,
      role: matched?.role || 'MAHASANTRI',
      action: 'PASSWORD_RESET_REQUESTED',
      entity: 'AUTH',
      summary: `Permohonan lupa kata sandi ${ticketCode} dikirim untuk diverifikasi Administrator.`,
      success: true,
      createdAt: nowIso,
    });
    // Simpan permanen segera agar permohonan tidak hilang bila server tertidur/berganti instans.
    persistAllState(true);

    // Generic non-enumerating response (never reveals whether email/NIM exists)
    res.json({
      ok: true,
      ticketCode,
      message: `Permohonan reset kata sandi (${ticketCode}) telah dicatat. Jika akun terdaftar, Administrator UPT. Ma’had akan memverifikasi dan memberikan kata sandi sementara melalui kontak Anda.`,
    });
  });

  // Admin: Verify & Approve/Reject Pending Account Registration
  type RegistrationResolveOutcome =
    | { ok: true; registration: AccountRegistrationRequest; user?: UserAccount }
    | { ok: false; status: number; error: string };

  /** Memproses satu permohonan pendaftaran (dipakai oleh verifikasi satu per satu maupun kolektif). */
  async function resolveRegistrationRequest(
    actor: UserAccount,
    fbToken: string | null,
    regId: string,
    approve: boolean,
    reviewNote: string
  ): Promise<RegistrationResolveOutcome> {
    const reg = dataset.registrationRequests.find((r) => r.id === regId);
    if (!reg || reg.status !== 'MENUNGGU_VERIFIKASI') {
      return { ok: false, status: 404, error: 'Permohonan pendaftaran tidak ditemukan atau sudah diproses.' };
    }
    const nowIso = new Date().toISOString();

    if (!approve) {
      reg.status = 'DITOLAK';
      reg.reviewedBy = actor.fullName;
      reg.reviewNote = reviewNote || 'Ditolak oleh Administrator UPT. Ma’had.';
      reg.reviewedAt = nowIso;
      pendingRegistrationPasswords.delete(reg.id);
      if (fbToken) {
        runCloudSyncBg(() => syncRegistrationToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, reg));
      }
      appendAudit(actor, 'REGISTRATION_REJECTED', 'REGISTRATION', `Menolak pendaftaran ${reg.ticketCode} (${reg.fullName}): ${reg.reviewNote}`, true);
      return { ok: true, registration: reg };
    }

    // Re-check uniqueness before creating active account
    if (dataset.users.some((u) => u.email.toLowerCase() === reg.email.toLowerCase())) {
      return { ok: false, status: 409, error: 'Email pendaftar sudah digunakan oleh akun aktif lain.' };
    }
    if (reg.nim) {
      if (dataset.users.some((u) => u.nim && u.nim.toLowerCase() === reg.nim!.toLowerCase())) {
        return { ok: false, status: 409, error: `NIM ${reg.nim} sudah digunakan oleh akun aktif lain.` };
      }
    }
    const normalizedRegNip =
      reg.nip && /^\d{6,}$/.test(reg.nip.replace(/[\s\-./]+/g, ''))
        ? reg.nip.replace(/[\s\-./]+/g, '')
        : reg.nip;
    if (normalizedRegNip) {
      const normNip = normalizeIdentityCode(normalizedRegNip);
      if (dataset.users.some((u) => u.nip && normalizeIdentityCode(u.nip) === normNip)) {
        return { ok: false, status: 409, error: `NIP ${normalizedRegNip} sudah digunakan oleh akun aktif lain.` };
      }
    }

    const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const roleLabel =
      reg.requestedRole === 'MAHASANTRI'
        ? reg.gender === 'PUTRA'
          ? 'Mahasantri Putra'
          : 'Mahasantri Putri'
        : reg.requestedRole === 'MUDABBIR'
          ? reg.gender === 'PUTRA'
            ? 'Mudabbir'
            : 'Mudabbirah'
          : reg.requestedRole === 'PIMPINAN'
            ? 'Pimpinan (Mudir / Sekretaris)'
            : reg.gender === 'PUTRA'
              ? 'Musyrif (Pengasuh Putra)'
              : 'Musyrifah (Pengasuh Putri)';

    let scopeDormitoryId: string | undefined =
      reg.requestedRole === 'PIMPINAN' ? undefined : reg.gender === 'PUTRA' ? 'dorm_putra' : 'dorm_putri';
    let scopeFloorId: string | undefined;
    let studentId: string | undefined;
    let createdStudent: Student | null = null;
    const requiresProfileOnboarding = reg.requestedRole === 'MAHASANTRI';

    if (reg.requestedRole === 'MUDABBIR') {
      const floor = dataset.floors.find((f) => f.dormitoryId === scopeDormitoryId);
      scopeFloorId = floor?.id;
    }

    if (reg.requestedRole === 'MAHASANTRI') {
      studentId = `stu_${crypto.randomBytes(5).toString('hex')}`;
      // Penempatan lantai & kamar wajib diisi oleh Mahasantri pada saat login pertama kali
      const newStudent: Student = {
        id: studentId,
        userId,
        nim: reg.nim || `202599${String(dataset.students.length + 1).padStart(4, '0')}`,
        fullName: reg.fullName,
        gender: reg.gender,
        birthPlaceDate: '',
        religion: 'Islam',
        citizenship: 'WNI (Indonesia)',
        facultyId: reg.facultyId || dataset.faculties[0]?.id || 'fac_ftik',
        studyProgramId: reg.studyProgramId || dataset.studyPrograms[0]?.id || 'prodi_pai',
        cohort: String(new Date().getFullYear()),
        phone: reg.phone,
        email: reg.email,
        kipStatus: reg.kipStatus || 'AKTIF_KIP',
        entryYear: String(new Date().getFullYear()),
        coachingPeriod: dataset.institution.activePeriod,
        coachingStatus: 'AKTIF',
        dormitoryId: scopeDormitoryId || (reg.gender === 'PUTRA' ? 'dorm_putra' : 'dorm_putri'),
        floorId: '',
        roomId: '',
        mentorId: '',
        floorLeaderId: '',
        coachingGroupId: '',
        address: '',
        province: 'Sulawesi Tenggara',
        emergencyContact: '',
        guardianContact: '',
        profileCompleted: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      dataset.students.unshift(newStudent);
      createdStudent = newStudent;
    }

    const staffCategory: UserAccount['staffCategory'] =
      reg.requestedRole === 'PIMPINAN'
        ? 'MUDIR'
        : reg.requestedRole === 'MUDABBIR'
          ? reg.gender === 'PUTRI'
            ? 'MUDABBIRAH'
            : 'MUDABBIR'
          : reg.requestedRole === 'PENGASUH'
            ? reg.gender === 'PUTRI'
              ? 'MUSYRIFAH'
              : 'MUSYRIF'
            : undefined;
    const employmentStatus: UserAccount['employmentStatus'] =
      reg.requestedRole === 'MAHASANTRI'
        ? undefined
        : reg.requestedRole === 'PIMPINAN' || Boolean(normalizedRegNip)
          ? 'ASN'
          : 'NON_ASN';

    const newUser: UserAccount = {
      id: userId,
      uid: userId,
      email: reg.email,
      nim: reg.nim,
      nip: normalizedRegNip || undefined,
      identityType: normalizedRegNip ? 'NIP' : undefined,
      staffCategory,
      employmentStatus,
      fullName: reg.fullName,
      gender: reg.gender,
      phone: reg.phone,
      role: reg.requestedRole,
      roleLabel,
      status: 'ACTIVE',
      scopeDormitoryId,
      scopeFloorId,
      studentId,
      requiresProfileOnboarding,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const hashedPwd = pendingRegistrationPasswords.get(reg.id);
    if (hashedPwd) {
      userPasswordRecords.set(newUser.id, hashedPwd);
      pendingRegistrationPasswords.delete(reg.id);
    }

    dataset.users.unshift(newUser);
    dataset.users = deduplicateUsers(dataset.users, BOOTSTRAP_SUPER_ADMIN_EMAIL);
    reg.status = 'DISETUJUI';
    reg.reviewedBy = actor.fullName;
    reg.reviewNote = reviewNote || 'Diverifikasi dan diaktifkan oleh Administrator.';
    reg.reviewedAt = nowIso;

    if (fbToken) {
      await syncUserAccountToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, newUser, hashedPwd || null).catch(() => false);
      if (createdStudent) {
        await syncStudentToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, createdStudent).catch(() => false);
      }
      runCloudSyncBg(() => syncRegistrationToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, reg));
    }

    if (reg.requestedRole === 'MAHASANTRI') {
      dataset.notifications.unshift({
        id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
        userId: newUser.id,
        title: 'Akun Diverifikasi — Lengkapi Data Diri & Asrama',
        message: 'Akun Anda telah aktif. Silakan lengkapi formulir biodata profil pengguna serta pilih gedung, lantai, dan nomor kamar asrama Anda.',
        type: 'TINDAK_LANJUT',
        read: false,
        createdAt: nowIso,
      });
    }

    appendAudit(actor, 'REGISTRATION_APPROVED', 'REGISTRATION', `Menyetujui pendaftaran ${reg.ticketCode} dan mengaktifkan akun ${newUser.fullName} (${newUser.role}).`, true);
    return { ok: true, registration: reg, user: newUser };
  }

  app.post('/api/admin/registrations/:id/resolve', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), async (req: AuthenticatedRequest, res) => {
    const outcome = await resolveRegistrationRequest(
      req.currentUser!,
      extractFirebaseIdToken(req),
      String(req.params.id),
      Boolean(req.body?.approve),
      sanitizePlainText(req.body?.reviewNote ?? '', 220)
    );
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    persistAllState(true);
    res.json({ ok: true, registration: outcome.registration, ...(outcome.user ? { user: outcome.user } : {}) });
  });

  // Verifikasi kolektif: setujui/tolak banyak pendaftaran sekaligus; kegagalan satu pendaftar tidak menghentikan yang lain.
  app.post('/api/admin/registrations/bulk-resolve', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), async (req: AuthenticatedRequest, res) => {
    const ids: string[] = Array.isArray(req.body?.ids)
      ? Array.from(new Set((req.body.ids as unknown[]).map((v) => String(v ?? '')).filter(Boolean))).slice(0, 300)
      : [];
    if (ids.length === 0) {
      res.status(400).json({ error: 'Pilih minimal satu pendaftaran.' });
      return;
    }
    const approve = Boolean(req.body?.approve);
    const reviewNote = sanitizePlainText(req.body?.reviewNote ?? '', 220);
    const fbToken = extractFirebaseIdToken(req);
    const succeeded: string[] = [];
    const failed: { id: string; name: string; error: string }[] = [];
    for (const id of ids) {
      const name = dataset.registrationRequests.find((r) => r.id === id)?.fullName || id;
      const outcome = await resolveRegistrationRequest(req.currentUser!, fbToken, id, approve, reviewNote);
      if (outcome.ok) succeeded.push(id);
      else failed.push({ id, name, error: outcome.error });
    }
    if (succeeded.length > 0) persistAllState(true);
    res.json({ ok: true, approve, succeeded, failed });
  });

  // Koreksi NIM / email pendaftar sebelum disetujui (salah ketik saat mendaftar).
  app.patch('/api/admin/registrations/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const reg = dataset.registrationRequests.find((r) => r.id === req.params.id);
    if (!reg || reg.status !== 'MENUNGGU_VERIFIKASI') {
      res.status(404).json({ error: 'Permohonan pendaftaran tidak ditemukan atau sudah diproses.' });
      return;
    }
    const changes: string[] = [];
    let nextNim: string | undefined;
    if (req.body?.nim !== undefined && reg.nim) {
      const nim = normalizeNimInput(req.body.nim);
      if (nim !== reg.nim) {
        const check = checkNimAvailable(dataset, nim, { registrationId: reg.id });
        if (!check.ok) {
          res.status(400).json({ error: check.error });
          return;
        }
        nextNim = nim;
      }
    }
    let nextEmail: string | undefined;
    if (req.body?.email !== undefined) {
      const email = normalizeEmailInput(req.body.email);
      if (email !== reg.email.toLowerCase()) {
        const check = checkEmailAvailable(dataset, email, { registrationId: reg.id });
        if (!check.ok) {
          res.status(400).json({ error: check.error });
          return;
        }
        nextEmail = email;
      }
    }
    if (nextNim !== undefined) {
      changes.push(`NIM ${reg.nim} → ${nextNim}`);
      reg.nim = nextNim;
    }
    if (nextEmail !== undefined) {
      changes.push(`email ${reg.email} → ${nextEmail}`);
      reg.email = nextEmail;
    }
    if (changes.length > 0) {
      appendAudit(req.currentUser!, 'REGISTRATION_CORRECTED', 'REGISTRATION', `Koreksi pendaftaran ${reg.ticketCode} (${reg.fullName}): ${changes.join('; ')}.`);
    }
    res.json({ ok: true, registration: reg });
  });

  // Admin: Resolve Forgot Password Request with Secure Temporary Password Hash
  app.post('/api/admin/password-resets/:id/resolve', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), async (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const fbToken = extractFirebaseIdToken(req);
    if (refreshPasswordResetMatches()) persistAllState();
    const resetReq = dataset.passwordResetRequests.find((r) => r.id === req.params.id);
    if (!resetReq || resetReq.status !== 'MENUNGGU_VERIFIKASI') {
      res.status(404).json({ error: 'Permohonan reset sandi tidak ditemukan atau sudah diproses.' });
      return;
    }

    const approve = Boolean(req.body?.approve);
    const temporaryPassword = String(req.body?.temporaryPassword ?? '');
    const resolutionNote = sanitizePlainText(req.body?.resolutionNote ?? '', 220);
    const nowIso = new Date().toISOString();

    if (!approve) {
      resetReq.status = 'DITOLAK';
      resetReq.resolvedBy = actor.fullName;
      resetReq.resolutionNote = resolutionNote || 'Permohonan tidak terverifikasi / ditolak.';
      resetReq.resolvedAt = nowIso;
      appendAudit(actor, 'PASSWORD_RESET_REJECTED', 'AUTH', `Menolak permohonan reset sandi ${resetReq.ticketCode}.`, true);
      res.json({ ok: true, resetRequest: resetReq });
      return;
    }

    if (!resetReq.matchedUserId) {
      res.status(400).json({ error: 'Identitas pada permohonan ini tidak cocok dengan akun terdaftar mana pun.' });
      return;
    }
    if (temporaryPassword.length < 8) {
      res.status(400).json({ error: 'Kata sandi sementara minimal 8 karakter.' });
      return;
    }

    const targetUser = dataset.users.find((u) => u.id === resetReq.matchedUserId);
    if (!targetUser) {
      res.status(404).json({ error: 'Akun target tidak ditemukan.' });
      return;
    }
    // Sandi akun Super Admin hanya boleh ditetapkan ulang oleh Super Admin.
    if (targetUser.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Reset sandi akun Super Admin hanya dapat disetujui oleh Super Admin.' });
      return;
    }

    const hashedTemp = hashPassword(temporaryPassword);
    userPasswordRecords.set(targetUser.id, hashedTemp);
    const provisioned = await provisionFirebaseManualCredentials(
      FIREBASE_RUNTIME_CONFIG,
      targetUser,
      temporaryPassword
    ).catch(() => ({ uids: [] as string[], primaryUid: undefined }));
    if (fbToken) {
      await syncUserAccountToCloud(
        FIREBASE_RUNTIME_CONFIG,
        fbToken,
        targetUser,
        hashedTemp,
        provisioned.uids
      ).catch(() => false);
    }

    resetReq.status = 'SELESAI';
    resetReq.resolvedBy = actor.fullName;
    resetReq.resolutionNote = resolutionNote || 'Kata sandi baru telah ditetapkan oleh Administrator. Segera ubah sandi setelah login.';
    resetReq.resolvedAt = nowIso;

    dataset.notifications.unshift({
      id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
      userId: targetUser.id,
      title: 'Kata Sandi Akun Diperbarui oleh Admin',
      message: `Permohonan reset kata sandi (${resetReq.ticketCode}) telah selesai diproses. Silakan ubah kata sandi Anda di menu Profil Pengguna.`,
      type: 'TINDAK_LANJUT',
      read: false,
      createdAt: nowIso,
    });

    appendAudit(actor, 'PASSWORD_RESET_COMPLETED', 'AUTH', `Menetapkan ulang kata sandi akun ${targetUser.fullName} (${resetReq.ticketCode}).`, true);
    persistAllState(true);
    res.json({ ok: true, resetRequest: resetReq });
  });

  // Exchange cryptographically verified Firebase Google ID Token for server API session
  app.post('/api/auth/firebase-exchange', rateLimit('fb-exchange', 30, 15 * 60 * 1000), async (req, res) => {
    const idToken = String(req.body?.idToken ?? '').trim();
    if (!idToken) {
      res.status(401).json({ error: 'Token autentikasi Firebase diperlukan.' });
      return;
    }

    let verified;
    try {
      verified = await verifyFirebaseIdToken(idToken, FIREBASE_PROJECT_ID);
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Verifikasi token Firebase gagal.',
      });
      return;
    }

    const email = verified.email;
    const displayName = sanitizePlainText(verified.displayName ?? '', 150);

    // Cold-start Cloud Hydration: automatically restore all saved users, profile photos, passwords & coaching data
    if (email === BOOTSTRAP_SUPER_ADMIN_EMAIL && !fullCloudHydrated) {
      try {
        const hydrated = await hydrateFullStateFromCloud(
          FIREBASE_RUNTIME_CONFIG,
          idToken,
          dataset,
          userPasswordRecords,
          adminPasscodeRecord,
          BOOTSTRAP_SUPER_ADMIN_EMAIL
        );
        if (hydrated.adminPasscodeRecord) {
          adminPasscodeRecord = hydrated.adminPasscodeRecord;
        }
        fullCloudHydrated = true;
        persistAllState();
        console.log(
          `[SIMA’HAD Cloud] Pemulihan cloud selesai (${hydrated.hydratedUsers} akun, ${hydrated.hydratedStudents} mahasantri, ${hydrated.hydratedReports} laporan fasilitas).`
        );
      } catch {
        // Non-fatal fallback
      }
    }

    const matchResult = findUserByVerifiedGoogleEmail(dataset, email, BOOTSTRAP_SUPER_ADMIN_EMAIL);
    let user = matchResult.user ?? undefined;
    if (user && matchResult.matchedVia === 'STUDENT_EMAIL' && (!user.email || user.email.endsWith('.simahad.internal'))) {
      user.email = email;
    }
    if (!user) {
      const restored = await hydrateSingleUserFromCloud(FIREBASE_RUNTIME_CONFIG, idToken, verified.uid);
      if (restored && restored.user.email.trim().toLowerCase() === email) {
        const existingIdx = dataset.users.findIndex(
          (u) =>
            u.id === restored.user.id ||
            u.uid === restored.user.uid ||
            u.email.trim().toLowerCase() === email
        );
        if (existingIdx >= 0) {
          dataset.users[existingIdx] = {
            ...dataset.users[existingIdx],
            ...restored.user,
            id: dataset.users[existingIdx].id,
            photoDataUrl: restored.user.photoDataUrl || dataset.users[existingIdx].photoDataUrl || null,
          };
          user = dataset.users[existingIdx];
        } else {
          dataset.users.push(restored.user);
          user = restored.user;
        }
        dataset.users = deduplicateUsers(dataset.users, BOOTSTRAP_SUPER_ADMIN_EMAIL);
        user = dataset.users.find((u) => u.id === user!.id || u.email.trim().toLowerCase() === email) || user;
        if (restored.passwordRecord && !userPasswordRecords.has(user.id)) {
          userPasswordRecords.set(user.id, restored.passwordRecord);
        }
        persistAllState();
      }
    }

    if (!user) {
      if (matchResult.pendingRegistration) {
        res.status(403).json({
          error: `Pendaftaran akun Anda (${matchResult.pendingRegistration.ticketCode}) sedang menunggu verifikasi Administrator UPT. Ma’had.`,
        });
        return;
      }
      if (matchResult.rejectedRegistration) {
        res.status(403).json({
          error: `Pendaftaran akun Anda (${matchResult.rejectedRegistration.ticketCode}) ditolak oleh Administrator UPT. Ma’had${matchResult.rejectedRegistration.reviewNote ? `: ${matchResult.rejectedRegistration.reviewNote}` : '.'}`,
        });
        return;
      }
      // No open self-registration that grants internal data access!
      res.status(403).json({
        error: `Email Google (${email}) belum terdaftar dalam database SIMA’HAD. Gunakan menu Daftar Akun untuk verifikasi Administrator.`,
      });
      return;
    }
    if (user.status !== 'ACTIVE') {
      res.status(403).json({ error: 'Akun Anda tidak aktif. Hubungi Administrator.' });
      return;
    }

    user.uid = verified.uid;
    if (displayName && user.role === 'SUPER_ADMIN' && user.fullName === 'Administrator Utama SIMA’HAD') {
      user.fullName = displayName;
    }
    user.lastLoginAt = new Date().toISOString();

    // Ensure Super Admin / verified user profile doc & system metadata stay synced in Firestore
    runCloudSyncBg(async () => {
      await syncUserAccountToCloud(FIREBASE_RUNTIME_CONFIG, idToken, user!, userPasswordRecords.get(user!.id) || null);
      if (user!.role === 'SUPER_ADMIN') {
        await syncSystemMetaToCloud(FIREBASE_RUNTIME_CONFIG, idToken, dataset, adminPasscodeRecord);
      }
    });

    const token = issueSessionToken(user.id, 'FIREBASE_GOOGLE');
    setSessionCookie(res, token);
    appendAudit(user, 'FIREBASE_GOOGLE_LOGIN', 'AUTH', `Autentikasi Firebase Google terverifikasi untuk ${user.email} (${user.role}).`, true);
    res.json({ token, user, authMode: 'FIREBASE_GOOGLE' });
  });

  app.post('/api/auth/change-password', requireAuth, async (req: AuthenticatedRequest, res) => {
    const newPassword = String(req.body?.newPassword ?? '');
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
      return;
    }
    const user = req.currentUser!;
    const fbToken = extractFirebaseIdToken(req);
    const hashed = hashPassword(newPassword);
    userPasswordRecords.set(user.id, hashed);
    if (user.role === 'SUPER_ADMIN') {
      adminPasscodeRecord = hashed;
    }

    const provisioned = await provisionFirebaseManualCredentials(
      FIREBASE_RUNTIME_CONFIG,
      user,
      newPassword
    ).catch(() => ({ uids: [] as string[], primaryUid: undefined }));
    if (fbToken) {
      await syncUserAccountToCloud(
        FIREBASE_RUNTIME_CONFIG,
        fbToken,
        user,
        hashed,
        provisioned.uids
      ).catch(() => false);
      if (user.role === 'SUPER_ADMIN') {
        await syncSystemMetaToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, dataset, adminPasscodeRecord).catch(() => false);
      }
    }

    appendAudit(user, 'PASSWORD_CHANGED', 'AUTH', 'Pengguna memperbarui kata sandi akun.', true);
    persistAllState(true);
    res.json({ ok: true, message: 'Kata sandi berhasil diperbarui.' });
  });

  app.post('/api/auth/logout', (req: AuthenticatedRequest, res) => {
    const extracted = extractRequestSessionToken(req);
    if (extracted?.source === 'COOKIE' && !hasTrustedCsrfSignal(req.headers)) {
      res.status(403).json({ error: 'Permintaan keluar ditolak karena validasi keamanan sesi (CSRF) tidak terpenuhi.' });
      return;
    }
    if (extracted) {
      const session = verifySessionToken(extracted.token);
      if (session) {
        revokedSessionJtis.add(session.jti);
        if (revokedSessionJtis.size > 5000) {
          const oldest = revokedSessionJtis.values().next().value;
          if (oldest) revokedSessionJtis.delete(oldest);
        }
        const user = dataset.users.find((u) => u.id === session.userId);
        if (user) {
          appendAudit(user, 'LOGOUT', 'AUTH', 'Pengguna keluar dari sesi SIMA’HAD.', true);
        }
      }
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.currentUser, authMode: req.authMode, token: req.sessionToken });
  });

  // =========================================================================
  // USER PROFILE (COMPLETE SELF IDENTITY + SAFE SELF-EDITABLE CONTACT FIELDS)
  // =========================================================================
  app.get('/api/profile/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const linkedStudent = user.studentId
      ? dataset.students.find((s) => s.id === user.studentId) || null
      : null;

    const studentDetails = linkedStudent
      ? {
          ...linkedStudent,
          facultyName: dataset.faculties.find((f) => f.id === linkedStudent.facultyId)?.name || '-',
          facultyCode: dataset.faculties.find((f) => f.id === linkedStudent.facultyId)?.code || '-',
          studyProgramName: dataset.studyPrograms.find((p) => p.id === linkedStudent.studyProgramId)?.name || '-',
          dormitoryName: dataset.dormitories.find((d) => d.id === linkedStudent.dormitoryId)?.name || '-',
          floorName: dataset.floors.find((fl) => fl.id === linkedStudent.floorId)?.name || '-',
          roomNumber: dataset.rooms.find((r) => r.id === linkedStudent.roomId)?.roomNumber || '-',
          mentorName: dataset.users.find((u) => u.id === linkedStudent.mentorId)?.fullName || '-',
          floorLeaderName: dataset.users.find((u) => u.id === linkedStudent.floorLeaderId)?.fullName || '-',
        }
      : null;

    const scopeDorm = user.scopeDormitoryId
      ? dataset.dormitories.find((d) => d.id === user.scopeDormitoryId)?.name || '-'
      : user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR' || user.role === 'PIMPINAN'
        ? 'Seluruh Asrama UPT. Ma’had Al-Jami’ah'
        : '-';
    const scopeFloor = user.scopeFloorId
      ? dataset.floors.find((fl) => fl.id === user.scopeFloorId)?.name || '-'
      : user.role === 'PENGASUH'
        ? 'Seluruh Lantai pada Asrama Binaan'
        : user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR' || user.role === 'PIMPINAN'
          ? 'Seluruh Lantai (Putra & Putri)'
          : '-';

    const scopedStudents = dataset.students.filter((stu) => canUserAccessStudent(user, stu));
    const scopedRooms = dataset.rooms.filter((r) => {
      if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR' || user.role === 'PIMPINAN') return true;
      if (user.role === 'PENGASUH') return !user.scopeDormitoryId || r.dormitoryId === user.scopeDormitoryId;
      if (user.role === 'MUDABBIR') return r.floorId === user.scopeFloorId;
      return linkedStudent ? r.id === linkedStudent.roomId : false;
    });

    const myAttendances = linkedStudent
      ? dataset.attendances.filter((a) => a.studentId === linkedStudent.id)
      : [];
    const myPresentCount = myAttendances.filter((a) => a.status === 'HADIR' || a.status === 'TERLAMBAT').length;
    const myAttendanceRate =
      myAttendances.length > 0 ? Math.round((myPresentCount / myAttendances.length) * 1000) / 10 : 0;
    const publishedEval = linkedStudent
      ? dataset.evaluationRecords.find((e) => e.studentId === linkedStudent.id && e.status === 'DIPUBLIKASIKAN')
      : null;

    res.json({
      user,
      authMode: req.authMode,
      student: studentDetails,
      scopeSummary: {
        dormitoryName: scopeDorm,
        floorName: scopeFloor,
        managedStudentCount: scopedStudents.length,
        managedRoomCount: scopedRooms.length,
      },
      personalSummary: {
        attendanceRate: myAttendanceRate,
        attendanceTotal: myAttendances.length,
        permissionCount: linkedStudent
          ? dataset.permissionRequests.filter((p) => p.studentId === linkedStudent.id).length
          : 0,
        achievementCount: linkedStudent
          ? dataset.achievements.filter((a) => a.studentId === linkedStudent.id).length
          : 0,
        latestLhpmScore: publishedEval?.finalScore ?? null,
        latestLhpmPredicate: publishedEval?.predicate ?? null,
      },
    });
  });

  app.put('/api/profile/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const fbToken = extractFirebaseIdToken(req);
    const body = req.body ?? {};

    // Lantai tugas Mudabbir/ah: dipilih mandiri satu kali, lalu terkunci (perubahan berikutnya hanya oleh Admin/Super Admin)
    let selfAssignedFloor: (typeof dataset.floors)[number] | undefined;
    if (body.scopeFloorId !== undefined) {
      if (user.role !== 'MUDABBIR') {
        res.status(403).json({ error: 'Lantai tugas hanya dapat dipilih mandiri oleh akun Mudabbir/Mudabbirah.' });
        return;
      }
      const requestedFloorId = sanitizePlainText(body.scopeFloorId, 60);
      if (requestedFloorId !== user.scopeFloorId) {
        if (user.scopeFloorLockedAt) {
          res.status(403).json({
            error: 'Lantai tugas Anda sudah dikunci. Perubahan hanya dapat dilakukan oleh Admin atau Super Admin.',
          });
          return;
        }
      }
      if (!user.scopeFloorLockedAt) {
        // Pilihan mencakup lantai Ma’had Putra maupun Ma’had Putri; gedung tugas mengikuti lantai yang dipilih
        selfAssignedFloor = dataset.floors.find((f) => f.id === requestedFloorId);
        if (!selfAssignedFloor) {
          res.status(400).json({ error: 'Pilih lantai tugas yang tersedia pada daftar lantai asrama.' });
          return;
        }
      }
    }

    if (body.photoDataUrl !== undefined && body.photoDataUrl !== null && body.photoDataUrl !== '') {
      const str = String(body.photoDataUrl);
      if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(str) || str.length > 450_000) {
        res.status(400).json({ error: 'Format foto profil tidak valid. Gunakan PNG/JPG/WEBP maksimal 300 KB.' });
        return;
      }
      user.photoDataUrl = str;
    } else if (body.photoDataUrl === null || body.photoDataUrl === '') {
      user.photoDataUrl = null;
    }

    if (body.phone !== undefined) {
      user.phone = sanitizePlainText(body.phone, 30);
    }
    if (body.address !== undefined) {
      user.address = sanitizePlainText(body.address, 240);
    }
    if (body.bioNote !== undefined) {
      user.bioNote = sanitizePlainText(body.bioNote, 240);
    }
    if (user.role !== 'MAHASANTRI') {
      if (body.fullName !== undefined) {
        const cleanName = sanitizePlainText(body.fullName, 120);
        if (cleanName.length < 3) {
          res.status(400).json({ error: 'Nama lengkap minimal 3 karakter.' });
          return;
        }
        user.fullName = cleanName;
      }
      if (body.nip !== undefined) {
        user.nip = sanitizePlainText(body.nip, 40);
      }
      if (body.positionUnit !== undefined) {
        user.positionUnit = sanitizePlainText(body.positionUnit, 120);
      }
    }

    const previousScopeFloorId = user.scopeFloorId;
    if (selfAssignedFloor) {
      user.scopeFloorId = selfAssignedFloor.id;
      user.scopeDormitoryId = selfAssignedFloor.dormitoryId;
      user.scopeFloorLockedAt = new Date().toISOString();
    }

    user.updatedAt = new Date().toISOString();

    // Sync allowed self-editable fields to linked Student record (strictly locking NIM, Email, KIP, Room, Faculty, Role, Status)
    if (user.studentId) {
      const stu = dataset.students.find((s) => s.id === user.studentId);
      if (stu) {
        const nextStudentPhone = body.phone !== undefined ? sanitizePlainText(body.phone, 30) : stu.phone;
        const nextFatherPhone = body.fatherPhone !== undefined ? sanitizePlainText(body.fatherPhone, 30) : (stu.fatherPhone || '');
        const nextMotherPhone = body.motherPhone !== undefined ? sanitizePlainText(body.motherPhone, 30) : (stu.motherPhone || '');

        if (body.fatherPhone !== undefined || body.motherPhone !== undefined) {
          const phoneCheck = validateParentWhatsappNumbers({
            studentPhone: nextStudentPhone,
            fatherPhone: nextFatherPhone,
            motherPhone: nextMotherPhone,
          });
          if (!phoneCheck.ok) {
            res.status(400).json({ error: phoneCheck.error });
            return;
          }
        } else if (body.phone !== undefined && (nextFatherPhone || nextMotherPhone)) {
          const stuNorm = normalizeWhatsappNumber(nextStudentPhone);
          const fNorm = normalizeWhatsappNumber(nextFatherPhone);
          const mNorm = normalizeWhatsappNumber(nextMotherPhone);
          if (stuNorm && fNorm && stuNorm === fNorm) {
            res.status(400).json({ error: 'Nomor HP Mahasantri tidak boleh sama dengan Nomor HP / WhatsApp Ayah.' });
            return;
          }
          if (stuNorm && mNorm && stuNorm === mNorm) {
            res.status(400).json({ error: 'Nomor HP Mahasantri tidak boleh sama dengan Nomor HP / WhatsApp Ibu.' });
            return;
          }
        }

        const hasInterestsPayload =
          body.quranMemorizationCategory !== undefined ||
          body.hadithMemorizationCategory !== undefined ||
          body.foreignLanguages !== undefined ||
          body.sportsInterest !== undefined;

        let validatedInterests: ReturnType<typeof validateStudentInterests> | null = null;
        if (hasInterestsPayload) {
          validatedInterests = validateStudentInterests(
            {
              quranMemorizationCategory: body.quranMemorizationCategory ?? stu.quranMemorizationCategory,
              quranMemorizationCustom: body.quranMemorizationCustom ?? stu.quranMemorizationCustom,
              hadithMemorizationCategory: body.hadithMemorizationCategory ?? stu.hadithMemorizationCategory,
              hadithMemorizationCustom: body.hadithMemorizationCustom ?? stu.hadithMemorizationCustom,
              foreignLanguages: body.foreignLanguages ?? stu.foreignLanguages,
              foreignLanguageCustom: body.foreignLanguageCustom ?? stu.foreignLanguageCustom,
              sportsInterest: body.sportsInterest ?? stu.sportsInterest,
            },
            { requireReligiousSelection: false }
          );
          if (!validatedInterests.ok) {
            res.status(400).json({ error: validatedInterests.error });
            return;
          }
        }

        // Umum (biodata & kontak yang boleh diperbarui mandiri)
        if (body.phone !== undefined) stu.phone = sanitizePlainText(body.phone, 30);
        if (body.kipStatus === 'AKTIF_KIP' || body.kipStatus === 'NON_KIP') stu.kipStatus = body.kipStatus;
        if (body.birthPlaceDate !== undefined) stu.birthPlaceDate = sanitizePlainText(body.birthPlaceDate, 100);
        if (body.nik !== undefined) stu.nik = sanitizePlainText(body.nik, 24);
        if (body.religion !== undefined) stu.religion = sanitizePlainText(body.religion, 40);
        if (body.citizenship !== undefined) stu.citizenship = sanitizePlainText(body.citizenship, 50);
        if (body.bloodType !== undefined) stu.bloodType = sanitizePlainText(body.bloodType, 10);

        // Domisili
        if (body.address !== undefined) stu.address = sanitizePlainText(body.address, 240);
        if (body.rtRw !== undefined) stu.rtRw = sanitizePlainText(body.rtRw, 30);
        if (body.village !== undefined) stu.village = sanitizePlainText(body.village, 100);
        if (body.district !== undefined) stu.district = sanitizePlainText(body.district, 100);
        if (body.city !== undefined) stu.city = sanitizePlainText(body.city, 100);
        if (body.province !== undefined) stu.province = sanitizePlainText(body.province, 100);
        if (body.postalCode !== undefined) stu.postalCode = sanitizePlainText(body.postalCode, 16);
        if (body.residenceType !== undefined) stu.residenceType = sanitizePlainText(body.residenceType, 120);

        // Orang Tua (Ayah & Ibu)
        if (body.fatherName !== undefined) stu.fatherName = sanitizePlainText(body.fatherName, 120);
        if (body.fatherAliveStatus !== undefined) stu.fatherAliveStatus = sanitizePlainText(body.fatherAliveStatus, 40);
        if (body.fatherEducation !== undefined) stu.fatherEducation = sanitizePlainText(body.fatherEducation, 60);
        if (body.fatherOccupation !== undefined) stu.fatherOccupation = sanitizePlainText(body.fatherOccupation, 80);
        if (body.fatherIncomeRange !== undefined) stu.fatherIncomeRange = sanitizePlainText(body.fatherIncomeRange, 80);
        if (body.fatherPhone !== undefined) stu.fatherPhone = sanitizePlainText(body.fatherPhone, 30);

        if (body.motherName !== undefined) stu.motherName = sanitizePlainText(body.motherName, 120);
        if (body.motherAliveStatus !== undefined) stu.motherAliveStatus = sanitizePlainText(body.motherAliveStatus, 40);
        if (body.motherEducation !== undefined) stu.motherEducation = sanitizePlainText(body.motherEducation, 60);
        if (body.motherOccupation !== undefined) stu.motherOccupation = sanitizePlainText(body.motherOccupation, 80);
        if (body.motherIncomeRange !== undefined) stu.motherIncomeRange = sanitizePlainText(body.motherIncomeRange, 80);
        if (body.motherPhone !== undefined) stu.motherPhone = sanitizePlainText(body.motherPhone, 30);
        if (body.parentsAddress !== undefined) stu.parentsAddress = sanitizePlainText(body.parentsAddress, 260);

        // Wali & Kontak Darurat
        if (body.guardianName !== undefined) stu.guardianName = sanitizePlainText(body.guardianName, 120);
        if (body.guardianRelation !== undefined) stu.guardianRelation = sanitizePlainText(body.guardianRelation, 60);
        if (body.guardianOccupation !== undefined) stu.guardianOccupation = sanitizePlainText(body.guardianOccupation, 80);
        if (body.guardianPhone !== undefined) stu.guardianPhone = sanitizePlainText(body.guardianPhone, 30);
        if (body.guardianAddress !== undefined) stu.guardianAddress = sanitizePlainText(body.guardianAddress, 260);
        if (body.emergencyContact !== undefined) stu.emergencyContact = sanitizePlainText(body.emergencyContact, 120);

        if (body.guardianContact !== undefined) {
          stu.guardianContact = sanitizePlainText(body.guardianContact, 140);
        } else if (body.guardianName !== undefined || body.guardianPhone !== undefined) {
          const gName = stu.guardianName || '';
          const gPhone = stu.guardianPhone || '';
          stu.guardianContact = gName && gPhone ? `${gName} (${gPhone})` : gName || gPhone;
        }

        // Identifikasi Minat & Bakat
        if (validatedInterests && validatedInterests.ok) {
          stu.quranMemorizationCategory = validatedInterests.data.quranMemorizationCategory;
          stu.quranMemorizationCustom = validatedInterests.data.quranMemorizationCustom;
          stu.hadithMemorizationCategory = validatedInterests.data.hadithMemorizationCategory;
          stu.hadithMemorizationCustom = validatedInterests.data.hadithMemorizationCustom;
          stu.foreignLanguages = validatedInterests.data.foreignLanguages;
          stu.foreignLanguageCustom = validatedInterests.data.foreignLanguageCustom;
          stu.sportsInterest = validatedInterests.data.sportsInterest;
        }

        stu.updatedAt = user.updatedAt;
      }
    }

    if (fbToken) {
      await syncUserAccountToCloud(
        FIREBASE_RUNTIME_CONFIG,
        fbToken,
        user,
        userPasswordRecords.get(user.id) || null
      ).catch(() => false);
      if (user.studentId) {
        const linkedStu = dataset.students.find((s) => s.id === user.studentId);
        if (linkedStu) {
          runCloudSyncBg(() => syncStudentToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, linkedStu));
        }
      }
    }

    if (selfAssignedFloor) {
      appendAudit(
        user,
        'SCOPE_FLOOR_SELF_ASSIGNED',
        'PROFILE',
        `${user.fullName} memilih lantai tugas ${selfAssignedFloor.name}${previousScopeFloorId && previousScopeFloorId !== selfAssignedFloor.id ? ` (sebelumnya ${dataset.floors.find((f) => f.id === previousScopeFloorId)?.name || previousScopeFloorId})` : ''}; lantai tugas kini terkunci.`,
        true
      );
    }
    appendAudit(user, 'UPDATE_OWN_PROFILE', 'PROFILE', `Pengguna ${user.fullName} memperbarui data profil pribadi.`, true);
    res.json({ ok: true, user });
  });

  // Mandatory First-Login Onboarding for Verified Mahasantri:
  // Captures complete personal profile + Dormitory (Putra/Putri), Floor, and Room placement,
  // syncing automatically into Admin Master Data and the assigned Floor Mudabbir/Mudabbirah portal.
  app.post('/api/profile/onboarding', requireAuth, requireRoles('MAHASANTRI'), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    if (!user.studentId) {
      res.status(400).json({ error: 'Data mahasantri tidak terhubung dengan akun ini.' });
      return;
    }
    const stu = dataset.students.find((s) => s.id === user.studentId);
    if (!stu) {
      res.status(404).json({ error: 'Profil mahasantri tidak ditemukan.' });
      return;
    }

    const body = req.body ?? {};
    const dormitoryId = sanitizePlainText(body.dormitoryId ?? '', 60);
    const floorId = sanitizePlainText(body.floorId ?? '', 60);
    const roomId = sanitizePlainText(body.roomId ?? '', 60);

    const dormitory = dataset.dormitories.find((d) => d.id === dormitoryId && d.status === 'AKTIF');
    if (!dormitory) {
      res.status(400).json({ error: 'Pilih gedung asrama yang valid (Ma’had Putra atau Ma’had Putri).' });
      return;
    }
    const floor = dataset.floors.find((f) => f.id === floorId && f.dormitoryId === dormitory.id);
    if (!floor) {
      res.status(400).json({ error: 'Lantai hunian tidak sesuai dengan gedung asrama yang dipilih.' });
      return;
    }
    const room = dataset.rooms.find((r) => r.id === roomId && r.floorId === floor.id && r.dormitoryId === dormitory.id);
    if (!room) {
      res.status(400).json({ error: 'Nomor kamar tidak ditemukan pada lantai yang dipilih.' });
      return;
    }
    if (room.status !== 'AKTIF') {
      res.status(400).json({ error: `Kamar ${room.roomNumber} sedang tidak aktif atau dalam perbaikan.` });
      return;
    }
    if (stu.roomId !== room.id && room.occupiedCount >= room.capacity) {
      res.status(400).json({
        error: `Kapasitas Kamar ${room.roomNumber} sudah penuh (${room.occupiedCount}/${room.capacity}). Silakan pilih kamar lain.`,
      });
      return;
    }

    // Validate required identity fields
    const phone = sanitizePlainText(body.phone ?? stu.phone, 30);
    const nik = sanitizePlainText(body.nik ?? '', 24);
    const birthPlaceDate = sanitizePlainText(body.birthPlaceDate ?? '', 100);
    const address = sanitizePlainText(body.address ?? '', 240);
    const village = sanitizePlainText(body.village ?? '', 100);
    const district = sanitizePlainText(body.district ?? '', 100);
    const city = sanitizePlainText(body.city ?? '', 100);
    const province = sanitizePlainText(body.province ?? 'Sulawesi Tenggara', 100);
    const fatherName = sanitizePlainText(body.fatherName ?? '', 120);
    const fatherPhone = sanitizePlainText(body.fatherPhone ?? '', 30);
    const motherName = sanitizePlainText(body.motherName ?? '', 120);
    const motherPhone = sanitizePlainText(body.motherPhone ?? '', 30);
    const guardianName = sanitizePlainText(body.guardianName ?? '', 120);
    const guardianPhone = sanitizePlainText(body.guardianPhone ?? '', 30);
    const emergencyContact = sanitizePlainText(body.emergencyContact ?? '', 120);

    if (!phone || !nik || !birthPlaceDate) {
      res.status(400).json({ error: 'Nomor HP/WhatsApp, NIK, dan Tempat/Tanggal Lahir wajib diisi.' });
      return;
    }
    if (!address || !village || !district || !city) {
      res.status(400).json({ error: 'Alamat lengkap domisili asal (Jalan, Desa/Kelurahan, Kecamatan, Kab/Kota) wajib diisi.' });
      return;
    }
    if (!fatherName || !motherName) {
      res.status(400).json({ error: 'Nama lengkap Ayah dan Ibu kandung wajib diisi.' });
      return;
    }
    const parentWaCheck = validateParentWhatsappNumbers({
      studentPhone: phone,
      fatherPhone,
      motherPhone,
    });
    if (!parentWaCheck.ok) {
      res.status(400).json({ error: parentWaCheck.error });
      return;
    }
    if (!guardianName || !guardianPhone || !emergencyContact) {
      res.status(400).json({ error: 'Nama Wali, Nomor HP Wali, dan Kontak Darurat wajib diisi.' });
      return;
    }

    const interestsCheck = validateStudentInterests(body, { requireReligiousSelection: true });
    if (!interestsCheck.ok) {
      res.status(400).json({ error: interestsCheck.error });
      return;
    }

    // Optional profile photo validation
    if (body.photoDataUrl !== undefined && body.photoDataUrl !== null && body.photoDataUrl !== '') {
      const str = String(body.photoDataUrl);
      if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(str) || str.length > 450_000) {
        res.status(400).json({ error: 'Format foto profil tidak valid. Gunakan PNG/JPG/WEBP maksimal 300 KB.' });
        return;
      }
      user.photoDataUrl = str;
    }

    // Optional faculty / study program verification
    const facultyId = sanitizePlainText(body.facultyId ?? stu.facultyId, 60);
    const studyProgramId = sanitizePlainText(body.studyProgramId ?? stu.studyProgramId, 60);
    const validFac = dataset.faculties.find((f) => f.id === facultyId);
    const validProdi = dataset.studyPrograms.find((p) => p.id === studyProgramId && p.facultyId === facultyId);
    if (validFac) stu.facultyId = validFac.id;
    if (validProdi) stu.studyProgramId = validProdi.id;

    // Update room occupancy atomically
    if (stu.roomId && stu.roomId !== room.id) {
      const prevRoom = dataset.rooms.find((r) => r.id === stu.roomId);
      if (prevRoom && prevRoom.occupiedCount > 0) {
        prevRoom.occupiedCount -= 1;
      }
    }
    if (stu.roomId !== room.id) {
      room.occupiedCount += 1;
    }

    const nowIso = new Date().toISOString();
    const resolvedGender = dormitory.category; // Keep student gender strictly aligned with chosen dormitory sector

    // Update Student record with complete personal profile & floor/room placement
    stu.gender = resolvedGender;
    stu.phone = phone;
    stu.nik = nik;
    stu.birthPlaceDate = birthPlaceDate;
    stu.religion = sanitizePlainText(body.religion ?? 'Islam', 40) || 'Islam';
    stu.citizenship = sanitizePlainText(body.citizenship ?? 'WNI (Indonesia)', 50) || 'WNI (Indonesia)';
    stu.bloodType = sanitizePlainText(body.bloodType ?? '', 20);

    stu.address = address;
    stu.rtRw = sanitizePlainText(body.rtRw ?? '', 30);
    stu.village = village;
    stu.district = district;
    stu.city = city;
    stu.province = province || 'Sulawesi Tenggara';
    stu.postalCode = sanitizePlainText(body.postalCode ?? '', 16);
    stu.residenceType = sanitizePlainText(body.residenceType ?? 'Asrama UPT. Ma’had Al-Jami’ah', 120);

    stu.fatherName = fatherName;
    stu.fatherAliveStatus = sanitizePlainText(body.fatherAliveStatus ?? 'Masih Hidup', 40);
    stu.fatherEducation = sanitizePlainText(body.fatherEducation ?? '', 60);
    stu.fatherOccupation = sanitizePlainText(body.fatherOccupation ?? '', 80);
    stu.fatherIncomeRange = sanitizePlainText(body.fatherIncomeRange ?? '', 80);
    stu.fatherPhone = fatherPhone;

    stu.motherName = motherName;
    stu.motherAliveStatus = sanitizePlainText(body.motherAliveStatus ?? 'Masih Hidup', 40);
    stu.motherEducation = sanitizePlainText(body.motherEducation ?? '', 60);
    stu.motherOccupation = sanitizePlainText(body.motherOccupation ?? '', 80);
    stu.motherIncomeRange = sanitizePlainText(body.motherIncomeRange ?? '', 80);
    stu.motherPhone = motherPhone;
    stu.parentsAddress = sanitizePlainText(body.parentsAddress ?? address, 260);

    stu.guardianName = guardianName;
    stu.guardianRelation = sanitizePlainText(body.guardianRelation ?? 'Orang Tua / Wali', 60);
    stu.guardianOccupation = sanitizePlainText(body.guardianOccupation ?? '', 80);
    stu.guardianPhone = guardianPhone;
    stu.guardianAddress = sanitizePlainText(body.guardianAddress ?? address, 260);
    stu.emergencyContact = emergencyContact;
    stu.guardianContact = `${guardianName} (${guardianPhone})`;

    // Identifikasi Minat & Bakat (Keagamaan, Bahasa Asing, Olahraga)
    stu.quranMemorizationCategory = interestsCheck.data.quranMemorizationCategory;
    stu.quranMemorizationCustom = interestsCheck.data.quranMemorizationCustom;
    stu.hadithMemorizationCategory = interestsCheck.data.hadithMemorizationCategory;
    stu.hadithMemorizationCustom = interestsCheck.data.hadithMemorizationCustom;
    stu.foreignLanguages = interestsCheck.data.foreignLanguages;
    stu.foreignLanguageCustom = interestsCheck.data.foreignLanguageCustom;
    stu.sportsInterest = interestsCheck.data.sportsInterest;

    // Sync Dormitory, Floor, Room, Mudabbir/Mudabbirah & Pengasuh
    stu.dormitoryId = dormitory.id;
    stu.floorId = floor.id;
    stu.roomId = room.id;
    stu.floorLeaderId = floor.floorLeaderId || '';
    stu.mentorId = floor.mentorId || '';
    stu.coachingGroupId = `grp_${floor.id}`;
    stu.profileCompleted = true;
    stu.updatedAt = nowIso;

    // Sync UserAccount
    user.gender = resolvedGender;
    user.roleLabel = resolvedGender === 'PUTRA' ? 'Mahasantri Putra' : 'Mahasantri Putri';
    user.phone = phone;
    user.address = address;
    user.scopeDormitoryId = dormitory.id;
    user.scopeFloorId = floor.id;
    user.requiresProfileOnboarding = false;
    user.updatedAt = nowIso;

    // Automatically notify the Floor Mudabbir / Mudabbirah so they see the newly assigned Mahasantri
    if (floor.floorLeaderId) {
      dataset.notifications.unshift({
        id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
        userId: floor.floorLeaderId,
        title: `Mahasantri Baru Masuk di ${floor.name}`,
        message: `${stu.fullName} (NIM ${stu.nim}) telah melengkapi biodata dan menempati Kamar ${room.roomNumber} (${dormitory.name} — ${floor.name}). Data otomatis masuk ke daftar binaan Anda.`,
        type: 'TINDAK_LANJUT',
        read: false,
        createdAt: nowIso,
      });
    }

    // Notify Admins so they know full identity data is ready for download
    const adminTargets = dataset.users.filter((u) => u.role === 'SUPER_ADMIN' || u.role === 'ADMIN_OPERATOR');
    for (const adm of adminTargets) {
      dataset.notifications.unshift({
        id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
        userId: adm.id,
        title: `Data Identitas Mahasantri Lengkap (${dormitory.name})`,
        message: `${stu.fullName} (NIM ${stu.nim}) telah mengisi biodata lengkap & menempati ${floor.name}, Kamar ${room.roomNumber}.`,
        type: 'TINDAK_LANJUT',
        read: false,
        createdAt: nowIso,
      });
    }

    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(async () => {
        await syncUserAccountToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, user, userPasswordRecords.get(user.id) || null);
        await syncStudentToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, stu);
      });
    }

    appendAudit(
      user,
      'MAHASANTRI_ONBOARDING_COMPLETED',
      'STUDENT',
      `${stu.fullName} (${stu.nim}) melengkapi profil perdana & memilih ${dormitory.name}, ${floor.name}, Kamar ${room.roomNumber}.`,
      true
    );

    res.json({ ok: true, user, student: stu });
  });

  // =========================================================================
  // SCOPED STATE FETCH
  // =========================================================================
  app.get('/api/state', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json(buildScopedState(req.currentUser!));
  });

  // Riwayat presensi per rentang tanggal (termasuk periode lama yang tidak ikut di /api/state).
  app.get('/api/attendances', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const day = /^\d{4}-\d{2}-\d{2}$/;
    const from = String(req.query.from ?? '');
    const to = String(req.query.to ?? '');
    if (!day.test(from) || !day.test(to) || from > to) {
      res.status(400).json({ error: 'Rentang tanggal tidak valid (format YYYY-MM-DD).' });
      return;
    }
    // Tanggal dibaca dalam WITA (UTC+8).
    const fromIso = new Date(`${from}T00:00:00+08:00`).toISOString();
    const toIso = new Date(Date.parse(`${to}T00:00:00+08:00`) + 24 * 3600 * 1000).toISOString();
    const isGlobalViewer = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR' || user.role === 'PIMPINAN';
    const visibleStudentIds = isGlobalViewer
      ? null
      : new Set(dataset.students.filter((stu) => canUserAccessStudent(user, stu)).map((s) => s.id));
    const records = dataset.attendances.filter(
      (a) => a.recordedAt >= fromIso && a.recordedAt < toIso && (!visibleStudentIds || visibleStudentIds.has(a.studentId))
    );
    if (records.length > 200_000) {
      res.status(400).json({ error: 'Rentang terlalu besar. Pilih rentang tanggal yang lebih pendek.' });
      return;
    }
    res.json({ from, to, attendances: records });
  });

  // =========================================================================
  // INSTITUTION SETTINGS & OFFICIAL LOGO UPLOAD (SUPER ADMIN ONLY)
  // =========================================================================
  app.put('/api/institution', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const logoDataUrl = body.logoDataUrl;
    if (logoDataUrl !== undefined && logoDataUrl !== null && logoDataUrl !== '') {
      const str = String(logoDataUrl);
      if (!/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/.test(str) || str.length > 350000) {
        res.status(400).json({ error: 'Format logo harus PNG/JPG/WEBP/SVG dengan ukuran maksimal 250KB.' });
        return;
      }
      dataset.institution.logoDataUrl = str;
    } else if (logoDataUrl === null) {
      dataset.institution.logoDataUrl = null;
    }

    const heroBannerDataUrl = body.heroBannerDataUrl;
    if (heroBannerDataUrl !== undefined && heroBannerDataUrl !== null && heroBannerDataUrl !== '') {
      const str = String(heroBannerDataUrl);
      if (!/^data:image\/(png|jpeg|jpg|webp);base64,/.test(str) || str.length > 1400000) {
        res.status(400).json({ error: 'Format banner beranda harus PNG/JPG/WEBP dengan ukuran maksimal 1MB.' });
        return;
      }
      dataset.institution.heroBannerDataUrl = str;
    } else if (heroBannerDataUrl === null) {
      dataset.institution.heroBannerDataUrl = null;
    }

    const fields: (keyof typeof dataset.institution)[] = [
      'appName', 'fullName', 'unitName', 'parentInstitution', 'tagline',
      'leaderName', 'leaderTitle', 'leaderNip', 'address', 'phone', 'email',
      'website', 'activeCoachingYear', 'activePeriod',
    ];
    for (const f of fields) {
      if (typeof body[f] === 'string' && body[f].trim().length > 0) {
        (dataset.institution as unknown as Record<string, unknown>)[f] = sanitizePlainText(body[f], 250);
      }
    }
    if (typeof body.lateThresholdMinutes === 'number' && body.lateThresholdMinutes >= 5 && body.lateThresholdMinutes <= 60) {
      dataset.institution.lateThresholdMinutes = Math.round(body.lateThresholdMinutes);
    }
    dataset.institution.updatedAt = new Date().toISOString();
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncInstitutionSettingsToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, dataset.institution));
    }
    appendAudit(req.currentUser!, 'UPDATE_INSTITUTION_SETTINGS', 'INSTITUTION', 'Memperbarui identitas kelembagaan / logo resmi.');
    res.json({ institution: dataset.institution });
  });

  // =========================================================================
  // MA'HAD PROFILE & ORGANIZATIONAL CHART EDITOR (SUPER ADMIN & ADMIN OPERATOR)
  // =========================================================================
  app.put('/api/mahad-profile', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const instPatch = (body.institution && typeof body.institution === 'object' ? body.institution : body) as Record<string, unknown>;
    const allowedInstFields: Array<
      keyof Pick<
        typeof dataset.institution,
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
      >
    > = [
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
    ];
    for (const f of allowedInstFields) {
      if (typeof instPatch[f] === 'string' && instPatch[f].trim().length > 0) {
        (dataset.institution as unknown as Record<string, unknown>)[f] = sanitizePlainText(instPatch[f], 300);
      }
    }

    const nowIso = new Date().toISOString();
    const rawProfile = body.mahadProfile && typeof body.mahadProfile === 'object' ? body.mahadProfile : body;
    dataset.institution.mahadProfile = sanitizeMahadProfilePayload(
      rawProfile,
      req.currentUser!.fullName,
      nowIso
    );
    dataset.institution.updatedAt = nowIso;

    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncInstitutionSettingsToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, dataset.institution));
    }

    appendAudit(
      req.currentUser!,
      'UPDATE_MAHAD_PROFILE',
      'INSTITUTION',
      `${req.currentUser!.roleLabel} memperbarui profil UPT. Ma’had, visi & misi, bagan kepengurusan, atau informasi umum.`
    );
    res.json({
      ok: true,
      institution: dataset.institution,
      publicGovernance: buildPublicGovernanceDirectory(
        dataset.institution,
        deduplicateUsers(dataset.users, BOOTSTRAP_SUPER_ADMIN_EMAIL),
        dataset.dormitories,
        dataset.floors
      ),
    });
  });

  // =========================================================================
  // WEBSITE MEDIA MANAGER (SUPER ADMIN ONLY) — Logo, Hero Banner, Dorm Photos
  // =========================================================================
  const DEFAULT_DORM_IMAGES: Record<string, string> = {
    dorm_putra: DEFAULT_DORM_PUTRA_IMAGE_URL,
    dorm_putri: DEFAULT_DORM_PUTRI_IMAGE_URL,
  };

  app.put('/api/admin/media', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    const target = String(req.body?.target ?? '').toUpperCase();
    const imageDataUrl = req.body?.imageDataUrl;
    const dormitoryId = typeof req.body?.dormitoryId === 'string' ? req.body.dormitoryId.trim() : '';

    if (target !== 'LOGO' && target !== 'HERO_BANNER' && target !== 'DORMITORY') {
      res.status(400).json({ error: 'Target media tidak valid. Gunakan LOGO, HERO_BANNER, atau DORMITORY.' });
      return;
    }

    const isReset = imageDataUrl === null || imageDataUrl === '';
    if (!isReset) {
      const str = String(imageDataUrl);
      const mimeRegex = /^data:image\/(png|jpeg|jpg|webp);base64,/;
      const maxChars = target === 'LOGO' ? 400000 : 1400000;
      if (!mimeRegex.test(str) || str.length > maxChars) {
        res.status(400).json({
          error:
            target === 'LOGO'
              ? 'Format logo harus PNG/JPG/WEBP dengan ukuran maksimal 300KB.'
              : 'Format gambar harus PNG/JPG/WEBP dengan ukuran maksimal 1MB.',
        });
        return;
      }
    }

    if (target === 'LOGO') {
      dataset.institution.logoDataUrl = isReset ? null : String(imageDataUrl);
      dataset.institution.updatedAt = new Date().toISOString();
      const fbToken = extractFirebaseIdToken(req);
      if (fbToken) {
        runCloudSyncBg(() => syncInstitutionSettingsToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, dataset.institution));
      }
      appendAudit(
        req.currentUser!,
        'UPDATE_WEBSITE_MEDIA',
        'MEDIA',
        isReset ? 'Super Admin mereset Logo Resmi ke tampilan default.' : 'Super Admin memperbarui Logo Resmi institusi.'
      );
      res.json({ ok: true, institution: dataset.institution });
      return;
    }

    if (target === 'HERO_BANNER') {
      dataset.institution.heroBannerDataUrl = isReset ? null : String(imageDataUrl);
      dataset.institution.updatedAt = new Date().toISOString();
      const fbToken = extractFirebaseIdToken(req);
      if (fbToken) {
        runCloudSyncBg(() => syncInstitutionSettingsToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, dataset.institution));
      }
      appendAudit(
        req.currentUser!,
        'UPDATE_WEBSITE_MEDIA',
        'MEDIA',
        isReset ? 'Super Admin mereset Foto Banner Beranda ke gambar bawaan.' : 'Super Admin memperbarui Foto Banner Beranda utama.'
      );
      res.json({ ok: true, institution: dataset.institution });
      return;
    }

    // DORMITORY
    const dorm = dataset.dormitories.find((d) => d.id === dormitoryId);
    if (!dorm) {
      res.status(404).json({ error: 'Gedung asrama tidak ditemukan.' });
      return;
    }
    const fallbackUrl =
      DEFAULT_DORM_IMAGES[dorm.id] ||
      (dorm.category === 'PUTRI'
        ? DEFAULT_DORM_PUTRI_IMAGE_URL
        : DEFAULT_DORM_PUTRA_IMAGE_URL);
    dorm.imageUrl = isReset ? fallbackUrl : String(imageDataUrl);
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncDormitoryToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, dorm));
    }
    appendAudit(
      req.currentUser!,
      'UPDATE_WEBSITE_MEDIA',
      'MEDIA',
      isReset
        ? `Super Admin mereset Foto Gedung ${dorm.name} ke gambar bawaan.`
        : `Super Admin memperbarui Foto Gedung ${dorm.name}.`
    );
    res.json({ ok: true, dormitory: dorm });
  });

  // =========================================================================
  // USER & PENGURUS ACCOUNT MANAGEMENT (SUPER ADMIN / ADMIN OPERATOR)
  // =========================================================================
  app.post('/api/users', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), async (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const fbToken = extractFirebaseIdToken(req);
    const body = req.body ?? {};
    const password = String(body.password ?? '');

    const check = validatePengurusAccountInput(
      {
        staffCategory: body.staffCategory,
        role: body.role,
        roleLabel: sanitizePlainText(body.roleLabel ?? '', 100),
        fullName: sanitizePlainText(body.fullName ?? '', 140),
        email: typeof body.email === 'string' ? body.email : '',
        phone: sanitizePlainText(body.phone ?? '', 30),
        gender: body.gender === 'PUTRI' ? 'PUTRI' : 'PUTRA',
        employmentStatus: body.employmentStatus === 'NON_ASN' ? 'NON_ASN' : body.employmentStatus === 'ASN' ? 'ASN' : undefined,
        nip: sanitizePlainText(body.nip ?? '', 40),
        identityNumber: sanitizePlainText(body.identityNumber ?? '', 50),
        identityType: body.identityType,
        password,
        scopeDormitoryId: sanitizePlainText(body.scopeDormitoryId ?? '', 60),
        scopeFloorId: sanitizePlainText(body.scopeFloorId ?? '', 60),
        positionUnit: sanitizePlainText(body.positionUnit ?? '', 120),
      },
      { requirePassword: true }
    );

    if (!check.valid || !check.resolved) {
      res.status(400).json({ error: check.error || 'Data akun pengurus tidak valid.' });
      return;
    }

    const resolved = check.resolved;
    if (resolved.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat membuat akun Super Admin.' });
      return;
    }

    if (dataset.users.some((u) => u.email.toLowerCase() === resolved.email.toLowerCase())) {
      res.status(409).json({ error: 'Email tersebut sudah terdaftar pada akun lain.' });
      return;
    }
    if (resolved.nip) {
      const normNip = normalizeIdentityCode(resolved.nip);
      if (dataset.users.some((u) => u.nip && normalizeIdentityCode(u.nip) === normNip)) {
        res.status(409).json({ error: `NIP ${resolved.nip} sudah digunakan oleh akun lain.` });
        return;
      }
    }
    if (resolved.identityNumber) {
      const normId = normalizeIdentityCode(resolved.identityNumber);
      if (
        dataset.users.some(
          (u) =>
            (u.identityNumber && normalizeIdentityCode(u.identityNumber) === normId) ||
            (u.nip && normalizeIdentityCode(u.nip) === normId)
        )
      ) {
        res.status(409).json({ error: `Nomor identitas ${resolved.identityNumber} sudah digunakan oleh akun lain.` });
        return;
      }
    }

    const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const newUser: UserAccount = {
      id,
      uid: id,
      email: resolved.email,
      nip: resolved.nip,
      identityNumber: resolved.identityNumber,
      identityType: resolved.identityType,
      employmentStatus: resolved.employmentStatus,
      staffCategory: resolved.staffCategory,
      fullName: resolved.fullName,
      gender: resolved.gender,
      phone: resolved.phone,
      positionUnit: resolved.positionUnit,
      role: resolved.role,
      roleLabel: resolved.roleLabel,
      status: 'ACTIVE',
      scopeDormitoryId: resolved.scopeDormitoryId,
      scopeFloorId: resolved.scopeFloorId,
      // Lantai yang ditetapkan Admin saat membuat akun langsung terkunci
      scopeFloorLockedAt: resolved.role === 'MUDABBIR' && resolved.scopeFloorId ? nowIso : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const pwdRecord = hashPassword(password);
    userPasswordRecords.set(id, pwdRecord);
    const provisioned = await provisionFirebaseManualCredentials(
      FIREBASE_RUNTIME_CONFIG,
      newUser,
      password
    ).catch(() => ({ uids: [] as string[], primaryUid: undefined }));
    if (provisioned.primaryUid) {
      newUser.uid = provisioned.primaryUid;
    }
    dataset.users.unshift(newUser);
    dataset.users = deduplicateUsers(dataset.users, BOOTSTRAP_SUPER_ADMIN_EMAIL);
    if (fbToken) {
      await syncUserAccountToCloud(
        FIREBASE_RUNTIME_CONFIG,
        fbToken,
        newUser,
        pwdRecord,
        provisioned.uids
      ).catch(() => false);
    }

    const loginIdSummary = resolved.nip
      ? `NIP ${resolved.nip}`
      : resolved.identityNumber
        ? `ID ${resolved.identityNumber}`
        : resolved.email;
    appendAudit(
      actor,
      'CREATE_USER',
      'USER',
      `Membuat akun pengurus ${resolved.fullName} (${resolved.roleLabel} · ${resolved.employmentStatus}) dengan identitas login ${loginIdSummary}.`
    );
    persistAllState(true);
    res.status(201).json({ user: newUser });
  });

  app.put('/api/users/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), async (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const fbToken = extractFirebaseIdToken(req);
    const target = dataset.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }
    if (target.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Akun Super Admin terkunci dan tidak dapat diubah oleh peran lain.' });
      return;
    }
    if (isDataProtectionLocked(dataset) && actor.role !== 'SUPER_ADMIN') {
      res.status(403).json({
        error: 'Kunci Proteksi Data & Akun aktif. Hanya Super Admin yang dapat mengubah akun terdaftar.',
      });
      return;
    }

    const body = req.body ?? {};
    const newPassword = typeof body.password === 'string' ? body.password : '';
    if (newPassword.length > 0 && newPassword.length < 8) {
      res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
      return;
    }

    const check = validatePengurusAccountInput(
      {
        staffCategory: body.staffCategory || target.staffCategory,
        role: body.role || target.role,
        roleLabel: sanitizePlainText(body.roleLabel ?? target.roleLabel, 100),
        fullName: sanitizePlainText(body.fullName ?? target.fullName, 140),
        email: typeof body.email === 'string' ? body.email : target.email,
        phone: sanitizePlainText(body.phone ?? target.phone, 30),
        gender: body.gender === 'PUTRI' ? 'PUTRI' : body.gender === 'PUTRA' ? 'PUTRA' : target.gender,
        employmentStatus:
          body.employmentStatus === 'NON_ASN'
            ? 'NON_ASN'
            : body.employmentStatus === 'ASN'
              ? 'ASN'
              : target.employmentStatus,
        nip: body.nip !== undefined ? sanitizePlainText(body.nip, 40) : target.nip,
        identityNumber:
          body.identityNumber !== undefined ? sanitizePlainText(body.identityNumber, 50) : target.identityNumber,
        identityType: body.identityType ?? target.identityType,
        scopeDormitoryId:
          body.scopeDormitoryId !== undefined ? sanitizePlainText(body.scopeDormitoryId, 60) : target.scopeDormitoryId,
        scopeFloorId:
          body.scopeFloorId !== undefined ? sanitizePlainText(body.scopeFloorId, 60) : target.scopeFloorId,
        positionUnit: sanitizePlainText(body.positionUnit ?? target.positionUnit ?? '', 120),
      },
      { requirePassword: false }
    );

    if (!check.valid || !check.resolved) {
      res.status(400).json({ error: check.error || 'Pembaruan data akun pengurus tidak valid.' });
      return;
    }

    const resolved = check.resolved;
    if (resolved.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menetapkan peran Super Admin.' });
      return;
    }

    if (dataset.users.some((u) => u.id !== target.id && u.email.toLowerCase() === resolved.email.toLowerCase())) {
      res.status(409).json({ error: 'Email tersebut sudah terdaftar pada akun lain.' });
      return;
    }
    if (resolved.nip) {
      const normNip = normalizeIdentityCode(resolved.nip);
      if (dataset.users.some((u) => u.id !== target.id && u.nip && normalizeIdentityCode(u.nip) === normNip)) {
        res.status(409).json({ error: `NIP ${resolved.nip} sudah digunakan oleh akun lain.` });
        return;
      }
    }
    if (resolved.identityNumber) {
      const normId = normalizeIdentityCode(resolved.identityNumber);
      if (
        dataset.users.some(
          (u) =>
            u.id !== target.id &&
            ((u.identityNumber && normalizeIdentityCode(u.identityNumber) === normId) ||
              (u.nip && normalizeIdentityCode(u.nip) === normId))
        )
      ) {
        res.status(409).json({ error: `Nomor identitas ${resolved.identityNumber} sudah digunakan oleh akun lain.` });
        return;
      }
    }

    target.fullName = resolved.fullName;
    // Primary Super Admin core identity (role, email, status) is permanently locked
    if (!isProtectedPrimarySuperAdmin(target)) {
      target.email = resolved.email;
      target.staffCategory = resolved.staffCategory;
      target.role = resolved.role;
      target.roleLabel = resolved.roleLabel;
    } else {
      target.role = 'SUPER_ADMIN';
      target.status = 'ACTIVE';
    }
    target.phone = resolved.phone;
    target.gender = resolved.gender;
    target.employmentStatus = resolved.employmentStatus;
    target.nip = resolved.nip;
    target.identityNumber = resolved.identityNumber;
    target.identityType = resolved.identityType;
    target.positionUnit = resolved.positionUnit;
    const scopeFloorChanged = target.scopeFloorId !== resolved.scopeFloorId;
    target.scopeDormitoryId = resolved.scopeDormitoryId;
    target.scopeFloorId = resolved.scopeFloorId;
    target.updatedAt = new Date().toISOString();
    // Lantai yang ditetapkan Admin langsung terkunci; mengosongkan lantai membuka kunci agar Mudabbir/ah dapat memilih ulang
    if (!target.scopeFloorId) {
      target.scopeFloorLockedAt = undefined;
    } else if (scopeFloorChanged) {
      target.scopeFloorLockedAt = target.updatedAt;
    }

    let extraUids: string[] = [];
    if (newPassword.length >= 8) {
      const hashedNew = hashPassword(newPassword);
      if (isProtectedPrimarySuperAdmin(target)) {
        adminPasscodeRecord = hashedNew;
        userPasswordRecords.set(target.id, hashedNew);
      } else {
        userPasswordRecords.set(target.id, hashedNew);
      }
      const provisioned = await provisionFirebaseManualCredentials(
        FIREBASE_RUNTIME_CONFIG,
        target,
        newPassword
      ).catch(() => ({ uids: [] as string[], primaryUid: undefined }));
      extraUids = provisioned.uids;
    }

    if (fbToken) {
      await syncUserAccountToCloud(
        FIREBASE_RUNTIME_CONFIG,
        fbToken,
        target,
        userPasswordRecords.get(target.id) || null,
        extraUids
      ).catch(() => false);
      if (isProtectedPrimarySuperAdmin(target) && newPassword.length >= 8) {
        runCloudSyncBg(() => syncSystemMetaToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, dataset, adminPasscodeRecord));
      }
    }

    appendAudit(
      actor,
      'UPDATE_USER',
      'USER',
      `Memperbarui akun pengurus ${target.fullName} (${target.roleLabel})${newPassword ? ' termasuk pembaruan kata sandi' : ''}.`
    );
    persistAllState(true);
    res.json({ user: target });
  });

  app.patch('/api/users/:id/status', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const target = dataset.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }
    if (target.id === actor.id || isProtectedPrimarySuperAdmin(target)) {
      res.status(403).json({ error: 'Akun Super Admin Utama terkunci permanen dan tidak dapat dinonaktifkan.' });
      return;
    }
    if (target.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Tidak memiliki kewenangan mengubah akun Super Admin.' });
      return;
    }
    if (isDataProtectionLocked(dataset) && actor.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Kunci Proteksi Akun aktif. Hanya Super Admin yang dapat mengubah status akun.' });
      return;
    }
    const status = req.body?.status;
    if (status !== 'ACTIVE' && status !== 'INACTIVE' && status !== 'SUSPENDED') {
      res.status(400).json({ error: 'Status akun tidak valid.' });
      return;
    }
    target.status = status;
    target.updatedAt = new Date().toISOString();
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() =>
        syncUserAccountToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, target, userPasswordRecords.get(target.id) || null)
      );
    }
    appendAudit(actor, 'UPDATE_USER_STATUS', 'USER', `Mengubah status ${target.email} menjadi ${status}.`);
    res.json({ user: target });
  });

  app.patch('/api/users/:id/role', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const target = dataset.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    if (target.id === actor.id || isProtectedPrimarySuperAdmin(target)) {
      res.status(403).json({ error: 'Peran Akun Super Admin Utama terkunci permanen dan tidak boleh diubah.' });
      return;
    }
    const role = req.body?.role as SystemRole;
    if (!['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI'].includes(role)) {
      res.status(400).json({ error: 'Peran tidak valid.' });
      return;
    }
    const prev = target.role;
    target.role = role;
    if (req.body?.roleLabel) target.roleLabel = sanitizePlainText(req.body.roleLabel, 80);
    if (req.body?.scopeDormitoryId !== undefined) target.scopeDormitoryId = sanitizePlainText(req.body.scopeDormitoryId, 60) || undefined;
    if (req.body?.scopeFloorId !== undefined) {
      const nextFloorId = sanitizePlainText(req.body.scopeFloorId, 60) || undefined;
      if (nextFloorId !== target.scopeFloorId) {
        target.scopeFloorLockedAt = nextFloorId ? new Date().toISOString() : undefined;
      }
      target.scopeFloorId = nextFloorId;
    }
    target.updatedAt = new Date().toISOString();
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() =>
        syncUserAccountToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, target, userPasswordRecords.get(target.id) || null)
      );
    }
    appendAudit(actor, 'CHANGE_USER_ROLE', 'USER', `Mengubah peran ${target.email} dari ${prev} ke ${role}.`);
    res.json({ user: target });
  });

  app.delete('/api/users/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), async (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const target = dataset.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }

    const permission = canDeleteUserAccount(actor, target);
    if (!permission.allowed) {
      res.status(permission.statusCode ?? 403).json({
        error: permission.reason || 'Anda tidak memiliki izin untuk menghapus akun ini.',
      });
      return;
    }

    const summary = removeUserAccountFromDataset(
      dataset,
      target.id,
      { userPasswordRecords, pendingRegistrationPasswords },
      actor.fullName
    );
    if (!summary) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }

    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      await deleteUserAccountFromCloud(FIREBASE_RUNTIME_CONFIG, fbToken, summary.deletedUser).catch(() => false);
      if (summary.removedStudentId) {
        await deleteStudentFromCloud(FIREBASE_RUNTIME_CONFIG, fbToken, summary.removedStudentId).catch(() => false);
      }
      for (const regId of summary.updatedApprovedRegistrationIds) {
        const reg = dataset.registrationRequests.find((r) => r.id === regId);
        if (reg) {
          runCloudSyncBg(() => syncRegistrationToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, reg));
        }
      }
    }

    const identityInfo = [
      summary.deletedUser.email,
      summary.deletedUser.nim ? `NIM ${summary.deletedUser.nim}` : '',
      summary.deletedUser.nip ? `NIP ${summary.deletedUser.nip}` : '',
    ]
      .filter(Boolean)
      .join(' / ');

    appendAudit(
      actor,
      'DELETE_USER',
      'USER',
      `Menghapus permanen akun ${summary.deletedUser.fullName} (${summary.deletedUser.role} · status sebelumnya ${summary.deletedUser.status} · ${identityInfo})${summary.removedStudentId ? ' beserta data mahasantri terkait' : ''}.`,
      true
    );
    persistAllState(true);
    res.json({
      ok: true,
      deletedUserId: summary.deletedUser.id,
      deletedEmail: summary.deletedUser.email,
      removedStudentId: summary.removedStudentId ?? null,
    });
  });

  // =========================================================================
  // MASTER DATA MAHASANTRI (CRUD + BULK IMPORT WITH NIM VALIDATION)
  // =========================================================================
  app.post('/api/students', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const b = req.body ?? {};
    const nim = sanitizePlainText(b.nim ?? '', 30);
    const fullName = sanitizePlainText(b.fullName ?? '', 140);
    const gender = b.gender === 'PUTRI' ? 'PUTRI' : 'PUTRA';
    if (!/^[0-9A-Za-z\-]{5,30}$/.test(nim) || fullName.length < 2) {
      res.status(400).json({ error: 'NIM (5-30 karakter) dan Nama Lengkap wajib valid.' });
      return;
    }
    if (dataset.students.some((s) => s.nim.toLowerCase() === nim.toLowerCase())) {
      res.status(409).json({ error: `Duplikasi NIM: ${nim} sudah terdaftar.` });
      return;
    }

    const targetRoom = dataset.rooms.find((r) => r.id === b.roomId);
    const targetDorm = targetRoom ? dataset.dormitories.find((d) => d.id === targetRoom.dormitoryId) : undefined;
    if (!targetRoom || !targetDorm) {
      res.status(400).json({ error: 'Kamar penempatan wajib dipilih dan valid.' });
      return;
    }

    const check = validateRoomPlacement({ gender, roomId: '' }, targetRoom, targetDorm);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const floor = dataset.floors.find((f) => f.id === targetRoom.floorId);
    const studentId = `stu_${crypto.randomBytes(5).toString('hex')}`;
    const userId = `usr_${studentId}`;
    const email = sanitizePlainText(b.email || `${nim}@simahad.uinkendari.test`, 150).toLowerCase();
    const nowIso = new Date().toISOString();

    const newStudent: Student = {
      id: studentId,
      userId,
      nim,
      fullName,
      gender,
      birthPlaceDate: sanitizePlainText(b.birthPlaceDate || 'Kendari, 2006', 100),
      facultyId: sanitizePlainText(b.facultyId || dataset.faculties[0]?.id || 'fac_ftik', 60),
      studyProgramId: sanitizePlainText(b.studyProgramId || dataset.studyPrograms[0]?.id || 'prodi_pai', 60),
      cohort: sanitizePlainText(b.cohort || '2025', 10),
      phone: sanitizePlainText(b.phone || '-', 30),
      email,
      kipStatus: b.kipStatus === 'NON_KIP' || b.kipStatus === 'EVALUASI' ? b.kipStatus : 'AKTIF_KIP',
      entryYear: sanitizePlainText(b.entryYear || '2025', 10),
      coachingPeriod: dataset.institution.activePeriod,
      coachingStatus: 'AKTIF',
      dormitoryId: targetDorm.id,
      floorId: targetRoom.floorId,
      roomId: targetRoom.id,
      mentorId: floor?.mentorId || 'usr_pengasuh_1',
      floorLeaderId: floor?.floorLeaderId || 'usr_mudabbir_1',
      coachingGroupId: `grp_${targetRoom.floorId}`,
      address: sanitizePlainText(b.address || 'Kendari', 200),
      emergencyContact: sanitizePlainText(b.emergencyContact || '-', 40),
      guardianContact: sanitizePlainText(b.guardianContact || '-', 40),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    targetRoom.occupiedCount += 1;
    dataset.students.unshift(newStudent);
    const newStuUser: UserAccount = {
      id: userId,
      uid: userId,
      email,
      nim,
      fullName,
      gender,
      phone: newStudent.phone,
      role: 'MAHASANTRI',
      roleLabel: gender === 'PUTRA' ? 'Mahasantri Putra' : 'Mahasantri Putri',
      status: 'ACTIVE',
      scopeDormitoryId: targetDorm.id,
      scopeFloorId: targetRoom.floorId,
      studentId,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    dataset.users.push(newStuUser);
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(async () => {
        await syncStudentToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, newStudent);
        await syncUserAccountToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, newStuUser, null);
      });
    }

    appendAudit(req.currentUser!, 'CREATE_STUDENT', 'STUDENT', `Menambahkan mahasantri ${fullName} (${nim}) di kamar ${targetRoom.roomNumber}.`);
    res.status(201).json({ student: newStudent });
  });

  app.put('/api/students/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const stu = dataset.students.find((s) => s.id === req.params.id);
    if (!stu) {
      res.status(404).json({ error: 'Data mahasantri tidak ditemukan.' });
      return;
    }
    const b = req.body ?? {};
    if (b.fullName) stu.fullName = sanitizePlainText(b.fullName, 140);
    if (b.phone) stu.phone = sanitizePlainText(b.phone, 30);
    if (b.address) stu.address = sanitizePlainText(b.address, 200);
    if (b.coachingStatus && ['AKTIF', 'NONAKTIF', 'SELESAI', 'CUTI', 'MENGUNDURKAN_DIRI'].includes(b.coachingStatus)) {
      stu.coachingStatus = b.coachingStatus;
    }
    if (b.kipStatus && ['AKTIF_KIP', 'NON_KIP', 'EVALUASI'].includes(b.kipStatus)) {
      stu.kipStatus = b.kipStatus;
    }
    stu.updatedAt = new Date().toISOString();
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncStudentToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, stu));
    }
    appendAudit(req.currentUser!, 'UPDATE_STUDENT', 'STUDENT', `Memperbarui data mahasantri ${stu.fullName} (${stu.nim}) — status ${stu.coachingStatus}, beasiswa ${stu.kipStatus === 'NON_KIP' ? 'Non KIP' : stu.kipStatus === 'EVALUASI' ? 'Evaluasi KIP' : 'KIP'}.`);
    res.json({ student: stu });
  });

  // Edit identitas mahasantri (NIM, nama, email, HP, fakultas/prodi) — khusus Admin/Super Admin.
  // NIM baru langsung menjadi username login; kata sandi tidak berubah.
  app.put('/api/students/:id/identity', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const b = req.body ?? {};
    const nowIso = new Date().toISOString();
    const result = applyStudentIdentityUpdate(
      dataset,
      String(req.params.id),
      {
        nim: b.nim,
        fullName: b.fullName,
        email: b.email,
        phone: b.phone,
        facultyId: b.facultyId,
        studyProgramId: b.studyProgramId,
      },
      nowIso
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const stu = dataset.students.find((s) => s.id === req.params.id)!;
    const userAcc = dataset.users.find((u) => u.id === stu.userId || u.studentId === stu.id);
    if (result.changes.length === 0) {
      res.json({ ok: true, student: stu, changes: [] });
      return;
    }
    if (result.nimChanged && userAcc) {
      dataset.notifications.unshift({
        id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
        userId: userAcc.id,
        title: 'NIM Anda Telah Diperbarui',
        message: `Administrator memperbaiki NIM Anda dari ${result.oldNim} menjadi ${stu.nim}. Gunakan NIM ${stu.nim} untuk masuk; kata sandi tetap sama.`,
        type: 'TINDAK_LANJUT',
        read: false,
        createdAt: nowIso,
      });
    }
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncStudentToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, stu));
      if (userAcc) runCloudSyncBg(() => syncUserAccountToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, userAcc));
    }
    appendAudit(
      req.currentUser!,
      'UPDATE_STUDENT_IDENTITY',
      'STUDENT',
      `Koreksi data mahasantri ${stu.fullName}: ${result.changes.join('; ')}.`
    );
    res.json({ ok: true, student: stu, changes: result.changes });
  });

  // Kontrol Akses Formulir Output Pembinaan & Kelulusan (Khusus Admin & Super Admin)
  app.post('/api/admin/graduation-access', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const b = req.body ?? {};
    const unlocked = Boolean(b.unlocked);
    const studentIds: string[] = Array.isArray(b.studentIds)
      ? b.studentIds.map((id: unknown) => sanitizePlainText(String(id ?? ''), 80)).filter(Boolean)
      : [];
    const cohort = b.cohort ? sanitizePlainText(b.cohort, 20) : '';

    if (studentIds.length === 0 && !cohort) {
      res.status(400).json({ error: 'Pilih minimal satu mahasantri atau satu angkatan.' });
      return;
    }

    const idSet = new Set(studentIds);
    const targets = dataset.students.filter((s) => {
      if (s.coachingStatus === 'SELESAI') return false;
      if (idSet.size > 0 && idSet.has(s.id)) return true;
      if (cohort && s.cohort === cohort) return true;
      return false;
    });

    if (targets.length === 0) {
      res.status(404).json({ error: 'Tidak ditemukan mahasantri aktif yang sesuai kriteria.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const fbToken = extractFirebaseIdToken(req);

    for (const stu of targets) {
      stu.graduationFormUnlocked = unlocked;
      stu.graduationFormUnlockedAt = unlocked ? nowIso : undefined;
      stu.graduationFormUnlockedBy = unlocked ? req.currentUser!.fullName : undefined;
      stu.updatedAt = nowIso;

      if (unlocked) {
        dataset.notifications.unshift({
          id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
          userId: stu.userId,
          title: 'Akses Formulir Output Pembinaan & Kelulusan Dibuka',
          message: `Admin UPT. Ma’had telah membuka akses Formulir Output Pembinaan & Kelulusan untuk Anda. Silakan isi capaian akhir pembinaan pada menu Kelulusan & Output Pembinaan.`,
          type: 'EVALUASI',
          read: false,
          createdAt: nowIso,
        });
      }
      if (fbToken) {
        runCloudSyncBg(() => syncStudentToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, stu));
      }
    }

    appendAudit(
      req.currentUser!,
      unlocked ? 'UNLOCK_GRADUATION_FORM' : 'LOCK_GRADUATION_FORM',
      'STUDENT',
      `${unlocked ? 'Membuka' : 'Mengunci'} akses Formulir Output Pembinaan & Kelulusan untuk ${targets.length} mahasantri${cohort ? ` (Angkatan ${cohort})` : ''}.`
    );

    res.json({
      updatedCount: targets.length,
      unlocked,
      studentIds: targets.map((s) => s.id),
    });
  });

  // Pengisian Formulir Output Pembinaan & Kelulusan oleh Mahasantri -> Menunggu Verifikasi Admin.
  // Akun BELUM menjadi alumni sampai Admin/Super Admin menyetujui; selama menunggu, isian masih boleh diubah.
  app.post('/api/student/graduation-output', requireAuth, requireRoles('MAHASANTRI'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const stu = dataset.students.find((s) => s.id === actor.studentId || s.userId === actor.id);
    if (!stu) {
      res.status(404).json({ error: 'Profil mahasantri tidak ditemukan.' });
      return;
    }
    if (stu.coachingStatus === 'SELESAI' || stu.graduationOutput) {
      res.status(409).json({ error: 'Formulir kelulusan sudah diverifikasi dan akun Anda telah berstatus Alumni.' });
      return;
    }
    if (!stu.graduationFormUnlocked) {
      res.status(403).json({
        error: stu.graduationSubmission
          ? 'Akses formulir sedang dikunci Admin. Isian Anda tetap tersimpan dan menunggu verifikasi.'
          : 'Formulir Output Pembinaan & Kelulusan belum dibuka oleh Admin. Mohon tunggu pembukaan akses pada masa akhir pembinaan Anda.',
      });
      return;
    }

    const validation = validateGraduationOutputInput(req.body ?? {});
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const nowIso = new Date().toISOString();
    const record = buildGraduationOutputRecord(
      stu,
      validation.data,
      {
        dormitoryName: dataset.dormitories.find((d) => d.id === stu.dormitoryId)?.name,
        floorName: dataset.floors.find((f) => f.id === stu.floorId)?.name,
        roomNumber: dataset.rooms.find((r) => r.id === stu.roomId)?.roomNumber,
      },
      nowIso
    );
    const mode = storeGraduationSubmission(stu, record, nowIso);

    if (mode === 'CREATED') {
      for (const staff of dataset.users) {
        if (staff.status === 'ACTIVE' && (staff.role === 'SUPER_ADMIN' || staff.role === 'ADMIN_OPERATOR')) {
          dataset.notifications.unshift({
            id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
            userId: staff.id,
            title: `Verifikasi Alumni: ${stu.fullName}`,
            message: `${stu.fullName} (${stu.nim}) mengirim Formulir Output Pembinaan Lulus ${record.graduationYear}. Periksa dan verifikasi di menu Verifikasi Akun → Verifikasi Alumni.`,
            type: 'TINDAK_LANJUT',
            read: false,
            createdAt: nowIso,
          });
        }
      }
    }

    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) runCloudSyncBg(() => syncStudentToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, stu));

    appendAudit(
      actor,
      mode === 'CREATED' ? 'GRADUATION_SUBMITTED' : 'GRADUATION_SUBMISSION_EDITED',
      'STUDENT',
      `${stu.fullName} (${stu.nim}) ${mode === 'CREATED' ? 'mengirim' : 'memperbarui'} Formulir Output Pembinaan Lulus ${record.graduationYear}; menunggu verifikasi Admin.`
    );

    res.status(mode === 'CREATED' ? 201 : 200).json({ student: stu, pending: true, mode });
  });

  // Verifikasi Alumni (satu atau banyak sekaligus) — khusus Admin/Super Admin.
  app.post('/api/admin/graduation-submissions/resolve', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const ids: string[] = Array.isArray(req.body?.studentIds)
      ? Array.from(new Set((req.body.studentIds as unknown[]).map((v) => String(v ?? '')).filter(Boolean))).slice(0, 500)
      : [];
    if (ids.length === 0) {
      res.status(400).json({ error: 'Pilih minimal satu formulir alumni.' });
      return;
    }
    const approve = Boolean(req.body?.approve);
    const note = sanitizePlainText(req.body?.note ?? '', 220);
    const nowIso = new Date().toISOString();
    const fbToken = extractFirebaseIdToken(req);
    const succeeded: string[] = [];
    const failed: { id: string; name: string; error: string }[] = [];

    for (const id of ids) {
      const stu = dataset.students.find((s) => s.id === id);
      if (!stu) {
        failed.push({ id, name: id, error: 'Data mahasantri tidak ditemukan.' });
        continue;
      }
      if (approve) {
        const result = approveGraduationSubmission(dataset, stu, nowIso);
        if (!result.ok) {
          failed.push({ id, name: stu.fullName, error: result.error });
          continue;
        }
        dataset.notifications.unshift({
          id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
          userId: stu.userId,
          title: 'Formulir Kelulusan Disetujui',
          message: `Selamat! Formulir Output Pembinaan Lulus ${result.record.graduationYear} telah diverifikasi Admin. Akun Anda kini berstatus Alumni Ma’had.`,
          type: 'EVALUASI',
          read: false,
          createdAt: nowIso,
        });
        if (fbToken) {
          runCloudSyncBg(() => syncStudentToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, stu));
          if (result.account) runCloudSyncBg(() => syncUserAccountToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, result.account!));
        }
      } else {
        const result = rejectGraduationSubmission(stu, nowIso);
        if (!result.ok) {
          failed.push({ id, name: stu.fullName, error: result.error });
          continue;
        }
        dataset.notifications.unshift({
          id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
          userId: stu.userId,
          title: 'Formulir Kelulusan Belum Disetujui',
          message: `Formulir Output Pembinaan Anda belum disetujui Admin${note ? `: ${note}` : '.'} Status Anda tetap mahasantri aktif.`,
          type: 'TINDAK_LANJUT',
          read: false,
          createdAt: nowIso,
        });
        if (fbToken) runCloudSyncBg(() => syncStudentToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, stu));
      }
      succeeded.push(id);
    }

    if (succeeded.length > 0) {
      const names = succeeded
        .map((id) => dataset.students.find((s) => s.id === id))
        .filter(Boolean)
        .map((s) => `${s!.fullName} (${s!.nim})`);
      appendAudit(
        req.currentUser!,
        approve ? 'GRADUATION_APPROVED' : 'GRADUATION_REJECTED',
        'STUDENT',
        `${approve ? 'Menyetujui' : 'Menolak'} formulir kelulusan ${succeeded.length} mahasantri: ${names.slice(0, 20).join(', ')}${names.length > 20 ? ', …' : ''}.`
      );
      persistAllState(true);
    }
    res.json({ ok: true, approve, succeeded, failed });
  });

  // Kembalikan alumni yang terlanjur dikonversi menjadi mahasantri aktif — khusus Admin/Super Admin.
  app.post('/api/admin/students/:id/revert-alumni', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const stu = dataset.students.find((s) => s.id === req.params.id);
    if (!stu) {
      res.status(404).json({ error: 'Data mahasantri tidak ditemukan.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const result = revertAlumniToActive(dataset, stu, nowIso);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    dataset.notifications.unshift({
      id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
      userId: stu.userId,
      title: 'Status Anda Dikembalikan ke Mahasantri Aktif',
      message: result.roomRestored
        ? `Admin mengembalikan status Anda menjadi mahasantri aktif di ${result.roomLabel}.`
        : 'Admin mengembalikan status Anda menjadi mahasantri aktif. Penempatan kamar akan diatur oleh Admin.',
      type: 'TINDAK_LANJUT',
      read: false,
      createdAt: nowIso,
    });
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncStudentToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, stu));
      if (result.account) runCloudSyncBg(() => syncUserAccountToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, result.account!));
    }
    appendAudit(
      req.currentUser!,
      'ALUMNI_REVERTED_TO_ACTIVE',
      'STUDENT',
      `Mengembalikan ${stu.fullName} (${stu.nim}) dari Alumni menjadi Mahasantri Aktif${result.roomRestored ? ` (${result.roomLabel})` : ' (kamar perlu ditempatkan ulang)'}.`
    );
    res.json({ ok: true, student: stu, roomRestored: result.roomRestored, roomLabel: result.roomLabel });
  });

  app.post('/api/students/import', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const existingNims = new Set(dataset.students.map((s) => s.nim));
    const validation = validateStudentImportRows(rows, existingNims);

    const created: Student[] = [];
    const placementErrors = [...validation.errors];

    for (const row of validation.validRows) {
      const gender = row.gender === 'PUTRI' ? 'PUTRI' : 'PUTRA';
      const matchingDorm = dataset.dormitories.find((d) => d.category === gender && d.status === 'AKTIF');
      const availableRoom = matchingDorm
        ? dataset.rooms.find((r) => r.dormitoryId === matchingDorm.id && r.status === 'AKTIF' && r.occupiedCount < r.capacity)
        : undefined;

      if (!matchingDorm || !availableRoom) {
        placementErrors.push({
          rowNumber: 0,
          nim: row.nim,
          message: `Tidak ada kamar ${gender} yang masih memiliki kapasitas tersedia.`,
        });
        continue;
      }

      const fac = dataset.faculties.find((f) => f.code.toUpperCase() === (row.facultyCode || '').toUpperCase()) || dataset.faculties[0];
      const prodi = dataset.studyPrograms.find((p) => p.facultyId === fac.id) || dataset.studyPrograms[0];
      const floor = dataset.floors.find((f) => f.id === availableRoom.floorId);
      const studentId = `stu_${crypto.randomBytes(5).toString('hex')}`;
      const userId = `usr_${studentId}`;
      const nowIso = new Date().toISOString();
      const email = sanitizePlainText(row.email || `${row.nim}@simahad.uinkendari.test`, 150).toLowerCase();

      const stu: Student = {
        id: studentId,
        userId,
        nim: row.nim,
        fullName: sanitizePlainText(row.fullName, 140),
        gender,
        birthPlaceDate: 'Kendari, 2006',
        facultyId: fac.id,
        studyProgramId: prodi.id,
        cohort: sanitizePlainText(row.cohort || '2025', 10),
        phone: sanitizePlainText(row.phone || '-', 30),
        email,
        kipStatus: 'AKTIF_KIP',
        entryYear: '2025',
        coachingPeriod: dataset.institution.activePeriod,
        coachingStatus: 'AKTIF',
        dormitoryId: matchingDorm.id,
        floorId: availableRoom.floorId,
        roomId: availableRoom.id,
        mentorId: floor?.mentorId || 'usr_pengasuh_1',
        floorLeaderId: floor?.floorLeaderId || 'usr_mudabbir_1',
        coachingGroupId: `grp_${availableRoom.floorId}`,
        address: 'Kendari',
        emergencyContact: '-',
        guardianContact: '-',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      availableRoom.occupiedCount += 1;
      dataset.students.unshift(stu);
      dataset.users.push({
        id: userId,
        uid: userId,
        email,
        nim: stu.nim,
        fullName: stu.fullName,
        gender,
        phone: stu.phone,
        role: 'MAHASANTRI',
        roleLabel: gender === 'PUTRA' ? 'Mahasantri Putra' : 'Mahasantri Putri',
        status: 'ACTIVE',
        scopeDormitoryId: matchingDorm.id,
        scopeFloorId: availableRoom.floorId,
        studentId,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      created.push(stu);
    }

    appendAudit(req.currentUser!, 'IMPORT_STUDENTS', 'STUDENT', `Impor massal selesai: ${created.length} berhasil, ${placementErrors.length} ditolak.`);
    res.json({ importedCount: created.length, errors: placementErrors });
  });

  // =========================================================================
  // DORMITORY MANAGEMENT: ROOM TRANSFER & FACILITY REPORTS
  // =========================================================================
  app.post('/api/dormitories/transfer', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const studentId = String(req.body?.studentId ?? '');
    const toRoomId = String(req.body?.toRoomId ?? '');
    const reason = sanitizePlainText(req.body?.reason ?? '', 300);

    const student = dataset.students.find((s) => s.id === studentId);
    const toRoom = dataset.rooms.find((r) => r.id === toRoomId);
    const toDorm = toRoom ? dataset.dormitories.find((d) => d.id === toRoom.dormitoryId) : undefined;
    if (!student || !toRoom || !toDorm) {
      res.status(404).json({ error: 'Mahasantri atau kamar tujuan tidak ditemukan.' });
      return;
    }
    if (reason.length < 4) {
      res.status(400).json({ error: 'Alasan mutasi kamar wajib diisi minimal 4 karakter.' });
      return;
    }

    const check = validateRoomPlacement(student, toRoom, toDorm);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const fromRoom = dataset.rooms.find((r) => r.id === student.roomId);
    const toFloor = dataset.floors.find((f) => f.id === toRoom.floorId);

    if (fromRoom && fromRoom.occupiedCount > 0) {
      fromRoom.occupiedCount -= 1;
    }
    toRoom.occupiedCount += 1;

    const transferRecord = {
      id: `trf_${crypto.randomBytes(5).toString('hex')}`,
      studentId: student.id,
      studentName: student.fullName,
      nim: student.nim,
      fromDormitoryId: student.dormitoryId,
      fromFloorId: student.floorId,
      fromRoomId: student.roomId,
      fromRoomNumber: fromRoom?.roomNumber || '-',
      toDormitoryId: toDorm.id,
      toFloorId: toRoom.floorId,
      toRoomId: toRoom.id,
      toRoomNumber: toRoom.roomNumber,
      reason,
      approvedBy: req.currentUser!.fullName,
      createdAt: new Date().toISOString(),
    };

    student.dormitoryId = toDorm.id;
    student.floorId = toRoom.floorId;
    student.roomId = toRoom.id;
    if (toFloor?.floorLeaderId) student.floorLeaderId = toFloor.floorLeaderId;
    if (toFloor?.mentorId) student.mentorId = toFloor.mentorId;
    student.updatedAt = new Date().toISOString();

    const userAcc = dataset.users.find((u) => u.id === student.userId);
    if (userAcc) {
      userAcc.scopeDormitoryId = toDorm.id;
      userAcc.scopeFloorId = toRoom.floorId;
      userAcc.updatedAt = new Date().toISOString();
    }

    dataset.roomTransfers.unshift(transferRecord);
    appendAudit(
      req.currentUser!,
      'ROOM_TRANSFER',
      'DORMITORY',
      `Mutasi ${student.fullName} (${student.nim}) dari ${transferRecord.fromRoomNumber} ke ${transferRecord.toRoomNumber}.`
    );
    res.json({ transfer: transferRecord, student });
  });

  // Edit inventaris barang satu kamar (atau seluruh kamar satu lantai) — khusus Admin/Super Admin.
  app.put('/api/dormitories/rooms/:roomId/inventory', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const validation = normalizeInventoryInput(req.body?.items);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const result = applyRoomInventory(dataset, String(req.params.roomId), validation.items, req.body?.applyToFloor === true);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    appendAudit(req.currentUser!, 'ROOM_INVENTORY_UPDATE', 'DORMITORY', result.summary);
    res.json({ ok: true, updatedRoomIds: result.updatedRoomIds });
  });

  // Edit sebaran nomor kamar satu lantai (ubah nomor, tambah, hapus kamar kosong) — khusus Admin/Super Admin.
  app.put('/api/dormitories/floors/:floorId/rooms', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const rawRooms: unknown = req.body?.rooms;
    if (!Array.isArray(rawRooms)) {
      res.status(400).json({ error: 'Daftar kamar tidak valid.' });
      return;
    }
    const inputs = rawRooms.map((r: { id?: unknown; roomNumber?: unknown }) => ({
      id: typeof r?.id === 'string' ? r.id : null,
      roomNumber: String(r?.roomNumber ?? ''),
    }));
    const result = applyFloorRoomEdit(dataset, String(req.params.floorId), inputs, (dormitoryId) => {
      const sector = dormitoryId === 'dorm_putri' ? 'putri' : 'putra';
      let id = '';
      do {
        id = `room_${sector}_c${crypto.randomBytes(4).toString('hex')}`;
      } while (dataset.rooms.some((r) => r.id === id));
      return id;
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    appendAudit(req.currentUser!, 'ROOM_CATALOG_UPDATE', 'DORMITORY', result.summary);
    res.json({ ok: true, added: result.added, renamed: result.renamed, removed: result.removed });
  });

  app.post('/api/dormitories/facility-reports', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const roomId = String(req.body?.roomId ?? '');
    const room = dataset.rooms.find((r) => r.id === roomId);
    if (!room) {
      res.status(404).json({ error: 'Kamar tidak ditemukan.' });
      return;
    }
    const itemName = sanitizePlainText(req.body?.itemName ?? '', 120);
    const description = sanitizePlainText(req.body?.description ?? '', 400);
    if (itemName.length < 2 || description.length < 5) {
      res.status(400).json({ error: 'Nama fasilitas dan deskripsi kerusakan wajib diisi.' });
      return;
    }

    let evidenceImageDataUrl: string | null = null;
    let evidenceImageName: string | null = null;
    if (req.body?.evidenceImageDataUrl !== undefined && req.body?.evidenceImageDataUrl !== null && req.body?.evidenceImageDataUrl !== '') {
      const checked = validateFacilityEvidenceImage(
        req.body.evidenceImageDataUrl,
        req.body.evidenceImageName
      );
      if (!checked.ok) {
        res.status(400).json({ error: checked.error });
        return;
      }
      evidenceImageDataUrl = checked.dataUrl;
      evidenceImageName = checked.fileName;
    }

    const report = {
      id: `facrep_${crypto.randomBytes(5).toString('hex')}`,
      dormitoryId: room.dormitoryId,
      floorId: room.floorId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      itemName,
      description,
      severity: (['RINGAN', 'SEDANG', 'BERAT'].includes(req.body?.severity) ? req.body.severity : 'RINGAN') as 'RINGAN' | 'SEDANG' | 'BERAT',
      status: 'DILAPORKAN' as const,
      reportedBy: req.currentUser!.fullName,
      evidenceImageDataUrl,
      evidenceImageName,
      createdAt: new Date().toISOString(),
    };
    dataset.facilityReports.unshift(report);
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncFacilityReportToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, report));
    }
    appendAudit(
      req.currentUser!,
      'FACILITY_REPORT_CREATE',
      'DORMITORY',
      `Laporan kerusakan ${itemName} di kamar ${room.roomNumber}${evidenceImageDataUrl ? ' (dengan foto bukti)' : ''}.`
    );
    res.status(201).json({ report });
  });

  app.patch('/api/dormitories/facility-reports/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH'), (req: AuthenticatedRequest, res) => {
    const report = dataset.facilityReports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Laporan fasilitas tidak ditemukan.' });
      return;
    }
    const nextStatus = String(req.body?.status ?? '').toUpperCase();
    if (!['DILAPORKAN', 'DIPROSES', 'SELESAI'].includes(nextStatus)) {
      res.status(400).json({ error: 'Status laporan fasilitas tidak valid.' });
      return;
    }
    report.status = nextStatus as 'DILAPORKAN' | 'DIPROSES' | 'SELESAI';
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncFacilityReportToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, report));
    }
    appendAudit(req.currentUser!, 'FACILITY_REPORT_UPDATE', 'DORMITORY', `Laporan ${report.itemName} (Kamar ${report.roomNumber}) → ${nextStatus}.`);
    res.json({ report });
  });

  // =========================================================================
  // COACHING ACTIVITIES & DYNAMIC CATEGORIES
  // =========================================================================
  app.post('/api/activity-categories', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const name = sanitizePlainText(req.body?.name ?? '', 100);
    if (name.length < 3) {
      res.status(400).json({ error: 'Nama kategori minimal 3 karakter.' });
      return;
    }
    const cat = {
      id: `cat_${crypto.randomBytes(4).toString('hex')}`,
      name,
      mandatoryDefault: Boolean(req.body?.mandatoryDefault),
      active: true,
    };
    dataset.activityCategories.push(cat);
    appendAudit(req.currentUser!, 'CREATE_ACTIVITY_CATEGORY', 'ACTIVITY', `Menambahkan kategori kegiatan: ${name}.`);
    res.status(201).json({ category: cat });
  });

  app.post('/api/activities', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH'), (req: AuthenticatedRequest, res) => {
    const b = req.body ?? {};
    const title = sanitizePlainText(b.title ?? '', 160);
    const date = sanitizePlainText(b.date ?? '', 20);
    const startTime = sanitizePlainText(b.startTime ?? '', 10);
    const endTime = sanitizePlainText(b.endTime ?? '', 10);
    if (title.length < 3 || !date || !startTime || !endTime) {
      res.status(400).json({ error: 'Judul, tanggal, jam mulai, dan jam selesai kegiatan wajib diisi.' });
      return;
    }
    const targetScope = ['SEMUA', 'PUTRA', 'PUTRI', 'LANTAI'].includes(b.targetScope) ? b.targetScope : 'SEMUA';
    const targetFloorId = targetScope === 'LANTAI' && b.targetFloorId ? sanitizePlainText(b.targetFloorId, 60) : undefined;
    if (targetScope === 'LANTAI' && targetFloorId && !dataset.floors.some((f) => f.id === targetFloorId)) {
      res.status(400).json({ error: 'Lantai sasaran kegiatan tidak ditemukan.' });
      return;
    }

    const categoryId = sanitizePlainText(b.categoryId || dataset.activityCategories[0]?.id || 'cat_lain', 60);
    const customCategoryName =
      categoryId === 'cat_lain' ? sanitizePlainText(b.customCategoryName ?? '', 120) : undefined;
    if (categoryId === 'cat_lain' && (!customCategoryName || customCategoryName.length < 3)) {
      res.status(400).json({ error: 'Nama kategori kegiatan (isian manual) minimal 3 karakter saat memilih Kegiatan Lainnya.' });
      return;
    }

    const recurrence: Activity['recurrence'] = ACTIVITY_RECURRENCES.includes(b.recurrence) ? b.recurrence : 'TUNGGAL';
    const recurrenceDays = normalizeRecurrenceDays(b.recurrenceDays);
    if (recurrence === 'HARI_TERTENTU' && recurrenceDays.length === 0) {
      res.status(400).json({ error: 'Pilih minimal satu hari pelaksanaan kegiatan.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const act: Activity = {
      id: `act_${crypto.randomBytes(5).toString('hex')}`,
      title,
      categoryId,
      ...(customCategoryName ? { customCategoryName } : {}),
      description: sanitizePlainText(b.description || '', 500),
      date,
      startTime,
      endTime,
      location: sanitizePlainText(b.location || 'Kompleks Ma’had Al-Jami’ah', 140),
      picName: sanitizePlainText(b.picName || req.currentUser!.fullName, 120),
      targetScope,
      targetFloorId,
      mandatory: b.mandatory !== false,
      recurrence,
      ...(recurrence === 'HARI_TERTENTU' ? { recurrenceDays } : {}),
      attendanceMethod: b.attendanceMethod === 'MANUAL' ? 'MANUAL' : 'QR_DINAMIS',
      status: 'TERJADWAL',
      createdAt: nowIso,
    };
    const checkInError = applyActivityCheckInPoint(act, b, nowIso);
    if (checkInError) {
      res.status(400).json({ error: checkInError });
      return;
    }
    dataset.activities.unshift(act);

    // Beritahu Mudabbir/Pengasuh (pelaksana sesi QR) & Mahasantri sasaran
    for (const u of dataset.users) {
      if (u.status !== 'ACTIVE') continue;
      if (u.role === 'MUDABBIR' || u.role === 'PENGASUH') {
        dataset.notifications.unshift({
          id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
          userId: u.id,
          title: 'Kegiatan Baru Terjadwal (Dasar Presensi)',
          message: `${title} (${date}, ${startTime}–${endTime} WITA). Buka sesi QR di menu Presensi QR Digital saat kegiatan dimulai.`,
          type: 'JADWAL',
          read: false,
          createdAt: nowIso,
        });
      } else if (u.role === 'MAHASANTRI') {
        const matchesScope =
          targetScope === 'SEMUA' ||
          (targetScope === 'PUTRA' && u.gender === 'PUTRA') ||
          (targetScope === 'PUTRI' && u.gender === 'PUTRI') ||
          (targetScope === 'LANTAI' && (!targetFloorId || u.scopeFloorId === targetFloorId));
        if (matchesScope) {
          dataset.notifications.unshift({
            id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
            userId: u.id,
            title: `Jadwal Kegiatan Baru: ${title}`,
            message: `Dilaksanakan pada ${date} pukul ${startTime}–${endTime} WITA di ${act.location}. Sesi QR dibuka oleh Mudabbir/Pengasuh saat acara berlangsung.`,
            type: 'JADWAL',
            read: false,
            createdAt: nowIso,
          });
        }
      }
    }

    syncScheduledActivitiesAndSessions(dataset, QR_TOKEN_SECRET);

    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncActivityToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, act));
    }
    appendAudit(req.currentUser!, 'CREATE_ACTIVITY', 'ACTIVITY', `Menjadwalkan kegiatan: ${title} (${date}).`);
    res.status(201).json({ activity: act });
  });

  app.patch('/api/activities/:id/status', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH'), (req: AuthenticatedRequest, res) => {
    const act = dataset.activities.find((a) => a.id === req.params.id);
    if (!act) {
      res.status(404).json({ error: 'Kegiatan tidak ditemukan.' });
      return;
    }
    const nextStatus = String(req.body?.status ?? '').toUpperCase();
    if (!['TERJADWAL', 'BERLANGSUNG', 'SELESAI', 'DIBATALKAN'].includes(nextStatus)) {
      res.status(400).json({ error: 'Status kegiatan tidak valid.' });
      return;
    }
    act.status = nextStatus as Activity['status'];
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncActivityToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, act));
    }
    appendAudit(req.currentUser!, 'UPDATE_ACTIVITY_STATUS', 'ACTIVITY', `Status kegiatan "${act.title}" → ${nextStatus}.`);
    persistAllState(true);
    res.json({ activity: act });
  });

  app.put('/api/activities/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH'), (req: AuthenticatedRequest, res) => {
    const act = dataset.activities.find((a) => a.id === req.params.id);
    if (!act) {
      res.status(404).json({ error: 'Kegiatan tidak ditemukan.' });
      return;
    }

    const b = req.body ?? {};
    const title = sanitizePlainText(b.title ?? '', 160);
    const date = sanitizePlainText(b.date ?? '', 20);
    const startTime = sanitizePlainText(b.startTime ?? '', 10);
    const endTime = sanitizePlainText(b.endTime ?? '', 10);
    if (title.length < 3 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
      res.status(400).json({ error: 'Judul (min. 3 karakter), tanggal, jam mulai, dan jam selesai kegiatan wajib valid.' });
      return;
    }

    const targetScope = ['SEMUA', 'PUTRA', 'PUTRI', 'LANTAI'].includes(b.targetScope) ? b.targetScope : act.targetScope;
    const targetFloorId = targetScope === 'LANTAI' && b.targetFloorId ? sanitizePlainText(b.targetFloorId, 60) : undefined;
    if (targetScope === 'LANTAI' && (!targetFloorId || !dataset.floors.some((f) => f.id === targetFloorId))) {
      res.status(400).json({ error: 'Lantai sasaran kegiatan wajib dipilih dan valid.' });
      return;
    }

    const categoryId = sanitizePlainText(b.categoryId || act.categoryId || 'cat_lain', 60);
    const customCategoryName =
      categoryId === 'cat_lain' ? sanitizePlainText(b.customCategoryName ?? '', 120) : undefined;
    if (categoryId === 'cat_lain' && (!customCategoryName || customCategoryName.length < 3)) {
      res.status(400).json({ error: 'Nama kategori kegiatan (isian manual) minimal 3 karakter saat memilih Kegiatan Lainnya.' });
      return;
    }

    const recurrence: Activity['recurrence'] = ACTIVITY_RECURRENCES.includes(b.recurrence) ? b.recurrence : act.recurrence;
    const recurrenceDays = b.recurrenceDays === undefined ? act.recurrenceDays ?? [] : normalizeRecurrenceDays(b.recurrenceDays);
    if (recurrence === 'HARI_TERTENTU' && recurrenceDays.length === 0) {
      res.status(400).json({ error: 'Pilih minimal satu hari pelaksanaan kegiatan.' });
      return;
    }

    const checkInProbe: Activity = { ...act };
    const checkInError = applyActivityCheckInPoint(checkInProbe, b, new Date().toISOString());
    if (checkInError) {
      res.status(400).json({ error: checkInError });
      return;
    }
    for (const key of ['checkInLat', 'checkInLng', 'checkInRadiusM', 'checkInEnabledAt'] as const) {
      if (checkInProbe[key] === undefined) delete act[key];
      else (act as unknown as Record<string, unknown>)[key] = checkInProbe[key];
    }

    act.title = title;
    act.categoryId = categoryId;
    if (customCategoryName) {
      act.customCategoryName = customCategoryName;
    } else {
      delete act.customCategoryName;
    }
    act.description = sanitizePlainText(b.description ?? '', 500);
    act.date = date;
    act.startTime = startTime;
    act.endTime = endTime;
    act.location = sanitizePlainText(b.location || 'Kompleks Ma’had Al-Jami’ah', 140);
    if (typeof b.picName === 'string' && b.picName.trim().length >= 2) {
      act.picName = sanitizePlainText(b.picName, 120);
    }
    act.targetScope = targetScope;
    act.targetFloorId = targetFloorId;
    act.mandatory = b.mandatory !== false;
    act.recurrence = recurrence;
    if (recurrence === 'HARI_TERTENTU') {
      act.recurrenceDays = recurrenceDays;
    } else {
      delete act.recurrenceDays;
    }
    act.attendanceMethod = b.attendanceMethod === 'MANUAL' ? 'MANUAL' : 'QR_DINAMIS';

    reconcileEditedActivitySchedule(dataset, act, QR_TOKEN_SECRET);

    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncActivityToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, act));
    }
    appendAudit(
      req.currentUser!,
      'UPDATE_ACTIVITY',
      'ACTIVITY',
      `Mengedit jadwal kegiatan "${act.title}" (${act.date}, ${act.startTime}–${act.endTime} WITA).`,
      true
    );
    persistAllState(true);
    res.json({ activity: act });
  });

  app.delete('/api/activities/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), async (req: AuthenticatedRequest, res) => {
    const summary = removeActivityFromDataset(dataset, req.params.id);
    if (!summary) {
      res.status(404).json({ error: 'Kegiatan tidak ditemukan.' });
      return;
    }

    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      await deleteActivityFromCloud(FIREBASE_RUNTIME_CONFIG, fbToken, summary.deletedActivity.id).catch(() => false);
    }

    appendAudit(
      req.currentUser!,
      'DELETE_ACTIVITY',
      'ACTIVITY',
      `Menghapus jadwal kegiatan "${summary.deletedActivity.title}" (${summary.deletedActivity.date}, ${summary.deletedActivity.startTime}–${summary.deletedActivity.endTime} WITA).`,
      true
    );
    persistAllState(true);
    res.json({
      ok: true,
      deletedActivityId: summary.deletedActivity.id,
      removedSessionIds: summary.removedSessionIds,
    });
  });

  // =========================================================================
  // DYNAMIC QR CODE ATTENDANCE ENGINE (20-MIN ROTATION, SCOPE LOCKED)
  // Hanya Mudabbir/Mudabbirah (khusus lantai binaannya) & Musyrif/Musyrifah/Pengasuh (seluruh mahasantri / lintas lantai).
  // =========================================================================
  // =========================================================================
  // CEKLOK & IZIN MUDABBIR/MUDABBIRAH (pengawasan keaktifan)
  // =========================================================================
  app.post('/api/mudabbir/check-ins', rateLimit('mudabbir-check-in', 30, 10 * 60 * 1000), requireAuth, requireRoles('MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    ensureMudabbirCollections(dataset);
    const activity = dataset.activities.find((a) => a.id === String(req.body?.activityId ?? ''));
    if (!activity) {
      res.status(404).json({ error: 'Kegiatan tidak ditemukan.' });
      return;
    }
    if (!activityRequiresCheckIn(activity)) {
      res.status(400).json({ error: 'Kegiatan ini tidak mewajibkan ceklok lokasi.' });
      return;
    }
    if (!isActivityForMudabbir(activity, actor, dataset.floors)) {
      res.status(403).json({ error: 'Kegiatan ini tidak ditujukan untuk lantai/asrama binaan Anda.' });
      return;
    }
    const nowMs = Date.now();
    const win = findCheckInWindow(activity, nowMs);
    if (!win) {
      res.status(409).json({
        error: `Ceklok hanya dapat dilakukan mulai 30 menit sebelum kegiatan (${activity.startTime} WITA) sampai kegiatan selesai (${activity.endTime} WITA).`,
      });
      return;
    }
    const existing = findCheckIn(dataset.mudabbirCheckIns, actor.id, activity.id, win.occurrenceDate);
    if (existing) {
      res.json({ checkIn: existing, alreadyCheckedIn: true });
      return;
    }
    if (findActiveLeave(dataset.mudabbirLeaveRequests, actor.id, activity.id, win.occurrenceDate)?.status === 'DISETUJUI') {
      res.status(409).json({ error: 'Anda tercatat izin pada pertemuan kegiatan ini.' });
      return;
    }
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const accuracyM = Math.max(0, Math.round(Number(req.body?.accuracy) || 0));
    if (!isValidLatitude(lat) || !isValidLongitude(lng)) {
      res.status(400).json({ error: 'Lokasi perangkat tidak terbaca. Aktifkan GPS/lokasi lalu coba lagi.' });
      return;
    }
    const radiusM = normalizeCheckInRadius(activity.checkInRadiusM);
    const distanceM = Math.round(distanceMeters(lat, lng, activity.checkInLat, activity.checkInLng));
    if (distanceM > radiusM) {
      appendAudit(actor, 'MUDABBIR_CHECK_IN_DENIED', 'ACTIVITY', `Ceklok ${activity.title} ditolak: ${distanceM} m dari lokasi (radius ${radiusM} m).`, false);
      res.status(403).json({
        error: `Anda berada ${distanceM} m dari lokasi ${activity.location} (batas ${radiusM} m). Ceklok hanya dapat dilakukan di lokasi kegiatan.`,
        distanceM,
        radiusM,
      });
      return;
    }
    const checkIn: MudabbirCheckIn = {
      id: `mci_${crypto.randomBytes(6).toString('hex')}`,
      activityId: activity.id,
      activityTitle: activity.title,
      occurrenceDate: win.occurrenceDate,
      userId: actor.id,
      userName: actor.fullName,
      gender: actor.gender,
      ...(actor.scopeFloorId ? { floorId: actor.scopeFloorId } : {}),
      checkedInAt: new Date(nowMs).toISOString(),
      late: nowMs > win.startMs + CHECK_IN_LATE_TOLERANCE_MS,
      lat: Math.round(lat * 1e6) / 1e6,
      lng: Math.round(lng * 1e6) / 1e6,
      accuracyM,
      distanceM,
      radiusM,
    };
    dataset.mudabbirCheckIns.unshift(checkIn);
    appendAudit(actor, 'MUDABBIR_CHECK_IN', 'ACTIVITY', `Ceklok ${activity.title} (${win.occurrenceDate}) — ${distanceM} m dari lokasi${checkIn.late ? ', terlambat' : ''}.`);
    res.status(201).json({ checkIn });
  });

  app.post('/api/mudabbir/leaves', requireAuth, requireRoles('MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    ensureMudabbirCollections(dataset);
    const b = req.body ?? {};
    const activity = dataset.activities.find((a) => a.id === String(b.activityId ?? ''));
    if (!activity || !activityRequiresCheckIn(activity)) {
      res.status(404).json({ error: 'Kegiatan yang mewajibkan ceklok tidak ditemukan.' });
      return;
    }
    if (!isActivityForMudabbir(activity, actor, dataset.floors)) {
      res.status(403).json({ error: 'Kegiatan ini tidak ditujukan untuk lantai/asrama binaan Anda.' });
      return;
    }
    const occurrenceDate = sanitizePlainText(String(b.occurrenceDate ?? ''), 10);
    const win = /^\d{4}-\d{2}-\d{2}$/.test(occurrenceDate) ? occurrenceWindow(activity, occurrenceDate) : null;
    if (!win) {
      res.status(400).json({ error: 'Kegiatan tidak dijadwalkan pada tanggal tersebut.' });
      return;
    }
    const nowMs = Date.now();
    if (nowMs >= win.endMs) {
      res.status(409).json({ error: 'Kegiatan pada tanggal tersebut sudah berakhir. Izin hanya dapat diajukan sampai kegiatan selesai.' });
      return;
    }
    if (win.startMs - nowMs > 30 * 24 * 3600 * 1000) {
      res.status(400).json({ error: 'Izin hanya dapat diajukan paling lama 30 hari sebelum kegiatan.' });
      return;
    }
    const reasonType: MudabbirLeaveReason = (['SAKIT', 'IZIN_KEGIATAN', 'LAINNYA'] as const).includes(b.reasonType) ? b.reasonType : 'LAINNYA';
    const reason = sanitizePlainText(String(b.reason ?? ''), 400);
    if (reason.length < 5) {
      res.status(400).json({ error: 'Keterangan izin wajib diisi (min. 5 karakter).' });
      return;
    }
    if (findCheckIn(dataset.mudabbirCheckIns, actor.id, activity.id, occurrenceDate)) {
      res.status(409).json({ error: 'Anda sudah ceklok pada pertemuan kegiatan ini.' });
      return;
    }
    if (findActiveLeave(dataset.mudabbirLeaveRequests, actor.id, activity.id, occurrenceDate)) {
      res.status(409).json({ error: 'Izin untuk pertemuan kegiatan ini sudah diajukan.' });
      return;
    }
    const attachmentDataUrl = typeof b.attachmentDataUrl === 'string' ? b.attachmentDataUrl : '';
    if (attachmentDataUrl && (!/^data:(image\/(png|jpe?g|webp)|application\/pdf);base64,/.test(attachmentDataUrl) || attachmentDataUrl.length > 1_400_000)) {
      res.status(400).json({ error: 'Lampiran harus berupa gambar (JPG/PNG/WEBP) atau PDF maksimal 1 MB.' });
      return;
    }
    const leave: MudabbirLeaveRequest = {
      id: `mlv_${crypto.randomBytes(6).toString('hex')}`,
      activityId: activity.id,
      activityTitle: activity.title,
      occurrenceDate,
      userId: actor.id,
      userName: actor.fullName,
      gender: actor.gender,
      ...(actor.scopeFloorId ? { floorId: actor.scopeFloorId } : {}),
      reasonType,
      reason,
      ...(attachmentDataUrl
        ? { attachmentDataUrl, attachmentName: sanitizePlainText(String(b.attachmentName ?? 'lampiran'), 120) }
        : {}),
      status: 'MENUNGGU',
      createdAt: new Date(nowMs).toISOString(),
    };
    dataset.mudabbirLeaveRequests.unshift(leave);
    const approverCategory = leaveApproverCategory(actor.gender);
    for (const u of dataset.users) {
      if (u.status !== 'ACTIVE' || u.role !== 'PENGASUH' || u.staffCategory !== approverCategory) continue;
      pushNotification(
        u.id,
        `Izin ${actor.gender === 'PUTRI' ? 'Mudabbirah' : 'Mudabbir'}: ${actor.fullName}`,
        `${actor.fullName} mengajukan izin (${LEAVE_REASON_LABELS[reasonType]}) untuk ${activity.title} pada ${occurrenceDate}. Keterangan: ${reason}`,
        'PRESENSI'
      );
    }
    appendAudit(actor, 'MUDABBIR_LEAVE_REQUEST', 'ACTIVITY', `Pengajuan izin ${LEAVE_REASON_LABELS[reasonType]} untuk ${activity.title} (${occurrenceDate}).`);
    res.status(201).json({ leave });
  });

  app.post('/api/mudabbir/leaves/:id/resolve', requireAuth, requireRoles('PENGASUH'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    ensureMudabbirCollections(dataset);
    const leave = dataset.mudabbirLeaveRequests.find((l) => l.id === req.params.id);
    if (!leave) {
      res.status(404).json({ error: 'Pengajuan izin tidak ditemukan.' });
      return;
    }
    if (actor.staffCategory !== leaveApproverCategory(leave.gender)) {
      res.status(403).json({
        error: `Izin ${leave.gender === 'PUTRI' ? 'Mudabbirah diputuskan oleh Musyrifah' : 'Mudabbir diputuskan oleh Musyrif'}.`,
      });
      return;
    }
    if (leave.status !== 'MENUNGGU') {
      res.status(409).json({ error: `Pengajuan izin ini sudah ${leave.status === 'DISETUJUI' ? 'disetujui' : 'ditolak'} oleh ${leave.resolvedByName || 'petugas lain'}.` });
      return;
    }
    const approve = req.body?.approve === true;
    const note = sanitizePlainText(String(req.body?.note ?? ''), 300);
    if (!approve && note.length < 3) {
      res.status(400).json({ error: 'Alasan penolakan wajib diisi.' });
      return;
    }
    leave.status = approve ? 'DISETUJUI' : 'DITOLAK';
    leave.resolvedById = actor.id;
    leave.resolvedByName = actor.fullName;
    leave.resolvedAt = new Date().toISOString();
    if (note) leave.resolutionNote = note;
    pushNotification(
      leave.userId,
      `Izin ${approve ? 'disetujui' : 'ditolak'}: ${leave.activityTitle}`,
      `Izin Anda untuk ${leave.activityTitle} (${leave.occurrenceDate}) ${approve ? 'disetujui' : 'ditolak'} oleh ${actor.fullName}.${note ? ` Catatan: ${note}` : ''}`,
      'PRESENSI'
    );
    appendAudit(actor, approve ? 'MUDABBIR_LEAVE_APPROVED' : 'MUDABBIR_LEAVE_REJECTED', 'ACTIVITY', `Izin ${leave.userName} untuk ${leave.activityTitle} (${leave.occurrenceDate}) ${approve ? 'disetujui' : 'ditolak'}.`);
    res.json({ leave });
  });

  app.post('/api/qr/sessions', requireAuth, requireRoles('PENGASUH', 'MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const activityId = String(req.body?.activityId ?? '');
    const rawScopeFloorId = String(req.body?.scopeFloorId || (actor.role === 'PENGASUH' ? 'ALL' : actor.scopeFloorId || ''));

    const activity = dataset.activities.find((a) => a.id === activityId);
    if (!activity) {
      res.status(404).json({ error: 'Kegiatan pembinaan tidak ditemukan.' });
      return;
    }

    // QR hanya dapat diterbitkan selama jam kegiatan berlangsung; sesi berakhir tepat pada jam selesai kegiatan
    const nowMs = Date.now();
    const activityWindow = findOngoingActivityWindow(activity, nowMs);
    if (!activityWindow) {
      const todayWindow = doesActivityOccurOnDate(activity, witaDateYmd(nowMs))
        ? computeActivityWindowWitaMs(witaDateYmd(nowMs), activity.startTime, activity.endTime)
        : null;
      const notStarted = activity.status !== 'DIBATALKAN' && todayWindow && nowMs < todayWindow.startMs;
      res.status(409).json({
        error: notStarted
          ? `Waktu presensi kegiatan ini belum dimulai. QR dapat diterbitkan mulai pukul ${activity.startTime} WITA.`
          : 'Waktu presensi kegiatan ini sudah berakhir atau kegiatan tidak dijadwalkan saat ini. QR tidak dapat diterbitkan.',
      });
      return;
    }

    const checkInGate = mudabbirCheckInGateError(actor, activity, nowMs);
    if (checkInGate) {
      res.status(403).json({ error: checkInGate });
      return;
    }

    let resolvedFloorId = rawScopeFloorId;
    let resolvedDormitoryId = 'ALL';
    let resolvedFloorName = 'Seluruh Mahasantri (Ma’had Putra & Ma’had Putri)';

    if (rawScopeFloorId === 'ALL') {
      if (actor.role !== 'PENGASUH') {
        appendAudit(actor, 'QR_SESSION_DENIED', 'ATTENDANCE_SESSION', 'Mudabbir ditolak membuka sesi QR untuk seluruh mahasantri.', false);
        res.status(403).json({
          error: 'Akses ditolak: Mudabbir/Mudabbirah hanya berwenang menyediakan QR Presensi untuk lantai binaannya.',
        });
        return;
      }
    } else {
      const floor = dataset.floors.find((f) => f.id === rawScopeFloorId);
      if (!floor) {
        res.status(404).json({ error: 'Lantai penugasan tidak ditemukan.' });
        return;
      }
      if (!canOpenQrSessionForFloor(actor, floor.id, floor.dormitoryId)) {
        appendAudit(actor, 'QR_SESSION_DENIED', 'ATTENDANCE_SESSION', `Ditolak membuka sesi QR lintas wilayah (${floor.name}).`, false);
        res.status(403).json({ error: `Akses ditolak: Anda tidak berwenang membuka sesi presensi untuk ${floor.name}.` });
        return;
      }
      resolvedFloorId = floor.id;
      resolvedDormitoryId = floor.dormitoryId;
      resolvedFloorName = floor.name;
    }

    const closesAtMs = activityWindow.endMs;
    const sessionId = `sess_${crypto.randomBytes(6).toString('hex')}`;
    const generated = generateDynamicQrToken({
      sessionId,
      activityId: activity.id,
      scopeFloorId: resolvedFloorId,
      sessionClosesAtMs: closesAtMs,
      nowMs,
      rotationTtlMs: QR_ROTATION_TTL_MS,
      secret: QR_TOKEN_SECRET,
    });

    const session: AttendanceSession = {
      id: sessionId,
      activityId: activity.id,
      activityTitle: activity.title,
      scopeDormitoryId: resolvedDormitoryId,
      scopeFloorId: resolvedFloorId,
      scopeFloorName: resolvedFloorName,
      openedBy: actor.id,
      openedByName: actor.fullName,
      openedAt: new Date(nowMs).toISOString(),
      closesAt: new Date(closesAtMs).toISOString(),
      status: 'OPEN',
      activeTokenId: generated.tokenId,
      activeToken: generated.token,
      tokenIssuedAt: generated.issuedAt,
      tokenExpiresAt: generated.expiresAt,
      rotationCount: 0,
    };

    activity.status = 'BERLANGSUNG';
    dataset.attendanceSessions.unshift(session);
    appendAudit(actor, 'QR_SESSION_OPEN', 'ATTENDANCE_SESSION', `Membuka sesi QR dinamis ${activity.title} untuk ${resolvedFloorName}.`);
    res.status(201).json({ session, serverTime: new Date(nowMs).toISOString() });
  });

  app.post('/api/qr/rotate', requireAuth, requireRoles('PENGASUH', 'MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const session = dataset.attendanceSessions.find((s) => s.id === req.body?.sessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi presensi tidak ditemukan.' });
      return;
    }
    if (session.status !== 'OPEN') {
      res.status(400).json({ error: 'Sesi presensi sudah ditutup.' });
      return;
    }
    if (!canOpenQrSessionForFloor(actor, session.scopeFloorId, session.scopeDormitoryId)) {
      res.status(403).json({ error: 'Anda tidak berwenang memperbarui QR sesi wilayah lain.' });
      return;
    }

    const nowMs = Date.now();
    const closesAtMs = Date.parse(session.closesAt);
    if (nowMs >= closesAtMs) {
      session.status = 'CLOSED';
      res.status(400).json({ error: 'Waktu sesi telah berakhir sehingga QR tidak dapat diperbarui.' });
      return;
    }
    const rotateActivity = dataset.activities.find((a) => a.id === session.activityId);
    const rotateGate = rotateActivity ? mudabbirCheckInGateError(actor, rotateActivity, nowMs) : null;
    if (rotateGate) {
      res.status(403).json({ error: rotateGate });
      return;
    }

    const rotated = generateDynamicQrToken({
      sessionId: session.id,
      activityId: session.activityId,
      scopeFloorId: session.scopeFloorId,
      sessionClosesAtMs: closesAtMs,
      nowMs,
      rotationTtlMs: QR_ROTATION_TTL_MS,
      secret: QR_TOKEN_SECRET,
    });

    session.activeTokenId = rotated.tokenId;
    session.activeToken = rotated.token;
    session.tokenIssuedAt = rotated.issuedAt;
    session.tokenExpiresAt = rotated.expiresAt;
    session.rotationCount += 1;

    appendAudit(actor, 'QR_TOKEN_ROTATED', 'ATTENDANCE_SESSION', `Rotasi token QR #${session.rotationCount} untuk ${session.activityTitle} (${session.scopeFloorName}).`);
    res.json({ session, serverTime: new Date(nowMs).toISOString() });
  });

  // Authoritative QR Validation endpoint (rate limited + atomic duplicate lock + cross-floor rejection)
  app.post('/api/qr/validate', rateLimit('qr-scan', 30, 5 * 60 * 1000), requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role === 'PIMPINAN') {
      res.status(403).json({ error: 'Akun Pimpinan tidak menggunakan fitur QR Presensi.' });
      return;
    }
    if (actor.role === 'ALUMNI') {
      res.status(403).json({ error: 'Akun Alumni Ma’had tidak lagi dapat melakukan presensi kegiatan kemahasantrian.' });
      return;
    }
    const rawToken = String(req.body?.token ?? '').trim();
    if (!rawToken) {
      res.status(400).json({ error: 'Token QR Code wajib dipindai atau dimasukkan.' });
      return;
    }

    // Identify target student: Mahasantri scans strictly for themselves!
    let targetStudent: Student | undefined;
    if (actor.role === 'MAHASANTRI') {
      targetStudent = dataset.students.find((s) => s.id === actor.studentId || s.userId === actor.id);
    } else if (req.body?.simulateStudentId && (actor.role === 'PENGASUH' || actor.role === 'MUDABBIR')) {
      targetStudent = dataset.students.find((s) => s.id === req.body.simulateStudentId);
    }

    if (!targetStudent) {
      res.status(400).json({ error: 'Data mahasantri tidak ditemukan untuk pemindaian QR.' });
      return;
    }
    if (targetStudent.coachingStatus !== 'AKTIF') {
      res.status(403).json({
        error: 'Status pembinaan mahasantri sudah tidak aktif / Alumni sehingga tidak dapat melakukan presensi.',
      });
      return;
    }

    // Locate session encoded inside token (or match activeToken)
    const parts = rawToken.split('.');
    let sessionIdFromPayload = '';
    if (parts.length === 3) {
      try {
        const decoded = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
        sessionIdFromPayload = String(decoded?.sid ?? '');
      } catch {
        // handled by validator
      }
    }

    const session = dataset.attendanceSessions.find((s) => s.id === sessionIdFromPayload);
    if (!session) {
      appendAudit(actor, 'QR_SCAN_REJECTED', 'ATTENDANCE', 'Pemindaian QR ditolak: token/sesi tidak valid.', false);
      res.status(400).json({ error: 'QR Code tidak valid atau sesi presensi tidak ditemukan.', code: 'MALFORMED_TOKEN' });
      return;
    }

    // Satu catatan per mahasantri per kegiatan per hari: tolak bila sudah tercatat pada sesi lain kegiatan yang sama
    const occurrenceRecord = findOccurrenceAttendance(dataset, session, targetStudent.id);
    if (occurrenceRecord && occurrenceRecord.sessionId !== session.id) {
      res.status(400).json({
        error: `Presensi ganda ditolak: kehadiran Anda pada kegiatan ini hari ini sudah tercatat (${occurrenceRecord.status}).`,
        code: 'DUPLICATE_ATTENDANCE',
      });
      return;
    }

    const outcome = validateQrAttendanceScan({
      rawToken,
      student: targetStudent,
      session,
      existingAttendances: dataset.attendances,
      activityStartIso: session.openedAt,
      lateThresholdMinutes: dataset.institution.lateThresholdMinutes,
      nowMs: Date.now(),
      secret: QR_TOKEN_SECRET,
    });

    if (!outcome.ok || !outcome.status) {
      appendAudit(
        actor,
        `QR_SCAN_REJECTED_${outcome.code}`,
        'ATTENDANCE',
        `Presensi QR ditolak untuk ${targetStudent.fullName} (${targetStudent.nim}): ${outcome.message}`,
        false
      );
      res.status(400).json({ error: outcome.message, code: outcome.code });
      return;
    }

    const record: AttendanceRecord = {
      id: `att_${session.id}_${targetStudent.id}`,
      sessionId: session.id,
      activityId: session.activityId,
      studentId: targetStudent.id,
      userId: targetStudent.userId,
      studentName: targetStudent.fullName,
      nim: targetStudent.nim,
      floorId: targetStudent.floorId,
      status: outcome.status,
      method: 'QR_DINAMIS',
      recordedAt: new Date().toISOString(),
      recordedBy: actor.id,
    };

    dataset.attendances.unshift(record);
    appendAudit(
      actor,
      'QR_ATTENDANCE_RECORDED',
      'ATTENDANCE',
      `Presensi QR sah (${record.status}) untuk ${targetStudent.fullName} (${targetStudent.nim}) pada ${session.activityTitle}.`
    );
    res.status(201).json({ record, message: outcome.message });
  });

  // Authorized manual fallback attendance (device/network constraint with mandatory reason)
  app.post('/api/qr/manual', requireAuth, requireRoles('PENGASUH', 'MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const session = dataset.attendanceSessions.find((s) => s.id === req.body?.sessionId);
    const student = dataset.students.find((s) => s.id === req.body?.studentId);
    const status = req.body?.status;
    const note = sanitizePlainText(req.body?.note ?? '', 250);

    if (!session || !student) {
      res.status(404).json({ error: 'Sesi presensi atau mahasantri tidak ditemukan.' });
      return;
    }
    const studentMatchesSession = session.scopeFloorId === 'ALL' || student.floorId === session.scopeFloorId;
    if (!canOpenQrSessionForFloor(actor, session.scopeFloorId, session.scopeDormitoryId) || !studentMatchesSession) {
      res.status(403).json({ error: 'Presensi manual hanya diizinkan untuk mahasantri dalam wilayah penugasan sesi ini.' });
      return;
    }
    if (!['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT'].includes(status) || note.length < 5) {
      res.status(400).json({ error: 'Status kehadiran dan alasan kendala perangkat/jaringan (min 5 karakter) wajib diisi.' });
      return;
    }
    if (actor.role === 'MUDABBIR' && (status === 'IZIN' || status === 'SAKIT')) {
      res.status(403).json({
        error: 'Izin/Sakit dari Mudabbir/Mudabbirah diajukan melalui Pengajuan Izin/Sakit Manual dan memerlukan persetujuan Musyrif/Musyrifah.',
      });
      return;
    }
    if (sessionNeedsMudabbirCheckIn(actor, session)) {
      const activityLocation = dataset.activities.find((a) => a.id === session.activityId)?.location ?? 'kegiatan';
      res.status(403).json({ error: `Lakukan ceklok di lokasi kegiatan (${activityLocation}) terlebih dahulu sebelum mencatat presensi manual.` });
      return;
    }
    const existing = findOccurrenceAttendance(dataset, session, student.id);
    if (existing) {
      res.status(409).json({ error: 'Kehadiran mahasantri pada sesi ini sudah tercatat. Gunakan fitur Koreksi Presensi.' });
      return;
    }

    const record: AttendanceRecord = {
      id: `att_${session.id}_${student.id}`,
      sessionId: session.id,
      activityId: session.activityId,
      studentId: student.id,
      userId: student.userId,
      studentName: student.fullName,
      nim: student.nim,
      floorId: student.floorId,
      status,
      method: 'MANUAL_OTORISASI',
      recordedAt: new Date().toISOString(),
      recordedBy: actor.id,
      note,
    };
    dataset.attendances.unshift(record);
    appendAudit(actor, 'MANUAL_ATTENDANCE', 'ATTENDANCE', `Presensi manual (${status}) untuk ${student.fullName}: ${note}.`);
    res.status(201).json({ record });
  });

  // Close & Reconcile Session (Unmarked -> IZIN/SAKIT if approved permission, else ALPA)
  app.post('/api/qr/close', requireAuth, requireRoles('PENGASUH', 'MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const session = dataset.attendanceSessions.find((s) => s.id === req.body?.sessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi presensi tidak ditemukan.' });
      return;
    }
    if (!canOpenQrSessionForFloor(actor, session.scopeFloorId, session.scopeDormitoryId)) {
      res.status(403).json({ error: 'Anda tidak berwenang menutup sesi wilayah lain.' });
      return;
    }
    if (session.status === 'RECONCILED') {
      res.status(400).json({ error: 'Sesi sudah ditutup dan direkonsiliasi.' });
      return;
    }

    session.closedAt = new Date().toISOString();
    const { izinCount, alpaCount } = reconcileSessionAttendance(dataset, session, actor.id);
    appendAudit(
      actor,
      'QR_SESSION_CLOSED_RECONCILED',
      'ATTENDANCE_SESSION',
      `Menutup & rekonsiliasi sesi ${session.activityTitle} (${session.scopeFloorName}): ${izinCount} izin/sakit, ${alpaCount} alpa.`
    );
    res.json({ session, reconciled: { izinCount, alpaCount } });
  });

  // Pengajuan Izin/Sakit manual oleh Mudabbir/Mudabbirah (izin tidak diajukan lewat aplikasi).
  // Hanya untuk mahasantri lantai binaannya, paling lambat 1 jam setelah presensi ditutup,
  // dan diputuskan oleh Musyrif (mahasantri putra) / Musyrifah (mahasantri putri) yang lebih dulu memproses.
  app.post('/api/qr/excuses', requireAuth, requireRoles('MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const session = dataset.attendanceSessions.find((s) => s.id === req.body?.sessionId);
    const student = dataset.students.find((s) => s.id === req.body?.studentId);
    const newStatus = req.body?.status;
    const reason = sanitizePlainText(req.body?.reason ?? '', 300);
    if (!session || !student) {
      res.status(404).json({ error: 'Sesi presensi atau mahasantri tidak ditemukan.' });
      return;
    }
    if (newStatus !== 'IZIN' && newStatus !== 'SAKIT') {
      res.status(400).json({ error: 'Status yang dapat diajukan hanya IZIN atau SAKIT.' });
      return;
    }
    if (reason.length < 5) {
      res.status(400).json({ error: 'Keterangan izin/sakit wajib diisi (min. 5 karakter).' });
      return;
    }
    const studentInSession =
      session.scopeFloorId === 'ALL'
        ? !session.scopeDormitoryId || session.scopeDormitoryId === 'ALL' || student.dormitoryId === session.scopeDormitoryId
        : student.floorId === session.scopeFloorId;
    if (!actor.scopeFloorId || student.floorId !== actor.scopeFloorId || !studentInSession) {
      res.status(403).json({ error: 'Pengajuan hanya dapat dilakukan untuk mahasantri pada lantai binaan Anda dalam sesi ini.' });
      return;
    }
    if (student.coachingStatus !== 'AKTIF') {
      res.status(400).json({ error: 'Status pembinaan mahasantri sudah tidak aktif.' });
      return;
    }
    const nowMs = Date.now();
    if (nowMs > getSessionClosedAtMs(session) + MANUAL_EXCUSE_GRACE_MS) {
      res.status(409).json({ error: 'Batas pengajuan izin/sakit manual sudah lewat (1 jam setelah presensi ditutup).' });
      return;
    }
    const occurrenceRecord = findOccurrenceAttendance(dataset, session, student.id);
    if (occurrenceRecord && occurrenceRecord.status !== 'ALPA') {
      res.status(409).json({ error: `Kehadiran mahasantri pada kegiatan ini sudah tercatat (${occurrenceRecord.status}).` });
      return;
    }
    const pending = dataset.attendanceCorrections.find(
      (c) => c.kind === 'IZIN_MANUAL' && c.status === 'MENUNGGU' && c.sessionId === session.id && c.studentId === student.id
    );
    if (pending) {
      res.status(409).json({ error: 'Pengajuan izin/sakit untuk mahasantri ini masih menunggu persetujuan Musyrif/Musyrifah.' });
      return;
    }

    const corr: AttendanceCorrection = {
      id: `corr_${crypto.randomBytes(5).toString('hex')}`,
      kind: 'IZIN_MANUAL',
      attendanceId: occurrenceRecord?.id ?? '',
      sessionId: session.id,
      activityId: session.activityId,
      studentId: student.id,
      studentName: student.fullName,
      studentGender: student.gender,
      floorId: student.floorId,
      activityTitle: session.activityTitle,
      previousStatus: occurrenceRecord?.status ?? 'BELUM_TERCATAT',
      newStatus,
      reason,
      requestedBy: actor.fullName,
      requestedById: actor.id,
      status: 'MENUNGGU',
      createdAt: new Date(nowMs).toISOString(),
    };
    dataset.attendanceCorrections.unshift(corr);

    const approverCategory = student.gender === 'PUTRI' ? 'MUSYRIFAH' : 'MUSYRIF';
    for (const u of dataset.users) {
      if (u.status !== 'ACTIVE' || u.role !== 'PENGASUH' || u.staffCategory !== approverCategory) continue;
      pushNotification(
        u.id,
        `Pengajuan ${newStatus} manual: ${student.fullName}`,
        `${actor.fullName} mengajukan ${newStatus} untuk ${student.fullName} (${student.nim}) pada ${session.activityTitle}. Keterangan: ${reason}`,
        'PRESENSI'
      );
    }
    appendAudit(actor, 'MANUAL_EXCUSE_REQUEST', 'ATTENDANCE', `Pengajuan ${newStatus} manual untuk ${student.fullName} pada ${session.activityTitle}: ${reason}.`);
    res.status(201).json({ correction: corr });
  });

  // Attendance Correction Request & Approval
  app.post('/api/qr/corrections', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const attendance = dataset.attendances.find((a) => a.id === req.body?.attendanceId);
    const newStatus = req.body?.newStatus;
    const reason = sanitizePlainText(req.body?.reason ?? '', 300);

    if (!attendance || !['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA'].includes(newStatus) || reason.length < 5) {
      res.status(400).json({ error: 'Data presensi, status baru, dan alasan koreksi (min 5 karakter) wajib valid.' });
      return;
    }
    if (actor.role === 'MUDABBIR' && (newStatus === 'IZIN' || newStatus === 'SAKIT')) {
      res.status(403).json({
        error: 'Izin/Sakit dari Mudabbir/Mudabbirah diajukan melalui Pengajuan Izin/Sakit Manual dan memerlukan persetujuan Musyrif/Musyrifah.',
      });
      return;
    }

    const act = dataset.activities.find((a) => a.id === attendance.activityId);
    const corr = {
      id: `corr_${crypto.randomBytes(5).toString('hex')}`,
      attendanceId: attendance.id,
      studentId: attendance.studentId,
      studentName: attendance.studentName,
      activityTitle: act?.title || attendance.activityId,
      previousStatus: attendance.status,
      newStatus,
      reason,
      requestedBy: actor.fullName,
      status: 'MENUNGGU' as const,
      createdAt: new Date().toISOString(),
    };
    dataset.attendanceCorrections.unshift(corr);
    appendAudit(actor, 'ATTENDANCE_CORRECTION_REQUEST', 'ATTENDANCE', `Pengajuan koreksi ${attendance.studentName}: ${attendance.status} -> ${newStatus}.`);
    res.status(201).json({ correction: corr });
  });

  app.post('/api/qr/corrections/:id/resolve', requireAuth, requireRoles('PENGASUH'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const corr = dataset.attendanceCorrections.find((c) => c.id === req.params.id);
    if (!corr || corr.status !== 'MENUNGGU') {
      res.status(404).json({ error: 'Pengajuan koreksi tidak ditemukan atau sudah diproses.' });
      return;
    }
    const approve = Boolean(req.body?.approve);

    if (corr.kind === 'IZIN_MANUAL') {
      const approverCategory = corr.studentGender === 'PUTRI' ? 'MUSYRIFAH' : 'MUSYRIF';
      if (actor.staffCategory !== approverCategory) {
        res.status(403).json({
          error: `Pengajuan izin/sakit manual mahasantri ${corr.studentGender === 'PUTRI' ? 'putri hanya dapat diputuskan oleh Musyrifah' : 'putra hanya dapat diputuskan oleh Musyrif'}.`,
        });
        return;
      }
      const session = dataset.attendanceSessions.find((s) => s.id === corr.sessionId);
      const student = dataset.students.find((s) => s.id === corr.studentId);
      const occurrenceRecord = session ? findOccurrenceAttendance(dataset, session, corr.studentId) : undefined;
      if (approve && occurrenceRecord && occurrenceRecord.status !== 'ALPA') {
        res.status(409).json({ error: `Kehadiran mahasantri sudah tercatat ${occurrenceRecord.status}; pengajuan tidak dapat disetujui.` });
        return;
      }
      const nowIso = new Date().toISOString();
      corr.status = approve ? 'DISETUJUI' : 'DITOLAK';
      corr.approvedBy = actor.fullName;
      corr.approvedById = actor.id;
      corr.resolvedAt = nowIso;
      corr.resolutionNote = sanitizePlainText(req.body?.note ?? '', 300) || undefined;
      if (approve) {
        const note = `${corr.newStatus} manual oleh ${corr.requestedBy}, disetujui ${actor.fullName}: ${corr.reason}`;
        if (occurrenceRecord) {
          occurrenceRecord.status = corr.newStatus;
          occurrenceRecord.note = note;
          corr.attendanceId = occurrenceRecord.id;
        } else if (session && student) {
          const record: AttendanceRecord = {
            id: `att_${session.id}_${student.id}`,
            sessionId: session.id,
            activityId: session.activityId,
            studentId: student.id,
            userId: student.userId,
            studentName: student.fullName,
            nim: student.nim,
            floorId: student.floorId,
            status: corr.newStatus,
            method: 'MANUAL_OTORISASI',
            recordedAt: nowIso,
            recordedBy: corr.requestedById || actor.id,
            note,
          };
          dataset.attendances.unshift(record);
          corr.attendanceId = record.id;
        }
      }
      if (corr.requestedById) {
        pushNotification(
          corr.requestedById,
          `Pengajuan ${corr.newStatus} ${corr.studentName} ${approve ? 'disetujui' : 'ditolak'}`,
          `${actor.fullName} ${approve ? 'menyetujui' : 'menolak'} pengajuan ${corr.newStatus} untuk ${corr.studentName} pada ${corr.activityTitle}.`,
          'PRESENSI'
        );
      }
      appendAudit(actor, 'MANUAL_EXCUSE_RESOLVED', 'ATTENDANCE', `Pengajuan ${corr.newStatus} manual ${corr.studentName} ${corr.status} oleh ${actor.fullName}.`);
      res.json({ correction: corr });
      return;
    }

    corr.status = approve ? 'DISETUJUI' : 'DITOLAK';
    corr.approvedBy = actor.fullName;
    corr.resolvedAt = new Date().toISOString();

    if (approve) {
      const att = dataset.attendances.find((a) => a.id === corr.attendanceId);
      if (att) {
        att.status = corr.newStatus;
        att.note = `Dikoreksi (${corr.previousStatus} → ${corr.newStatus}): ${corr.reason}`;
      }
    }
    appendAudit(actor, 'ATTENDANCE_CORRECTION_RESOLVED', 'ATTENDANCE', `Koreksi presensi ${corr.studentName} ${corr.status} oleh ${actor.fullName}.`);
    res.json({ correction: corr });
  });

  // =========================================================================
  // PERMISSION REQUESTS WORKFLOW
  // =========================================================================
  // =========================================================================
  // PERIZINAN & SURAT IZIN ELEKTRONIK
  // Izin > 24 jam / menginap: Mahasantri → Pengasuh/Musyrif(ah) pilihan → (setujui | tolak | rekomendasikan)
  //   → Mudir/Sekretaris (salah satu) → Surat Izin bernomor Ma'had & bertanda tangan.
  // Izin ≤ 24 jam: diputuskan Pengasuh/Musyrif asrama terkait tanpa surat izin.
  // Mudabbir/Mudabbirah tidak memverifikasi; mereka menerima pemberitahuan.
  // =========================================================================
  function pushNotification(userId: string, title: string, message: string, type: NotificationItem['type']): void {
    dataset.notifications.unshift({
      id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
      userId,
      title: sanitizePlainText(title, 160),
      message: sanitizePlainText(message, 400),
      type,
      read: false,
      createdAt: new Date().toISOString(),
    });
  }

  function activeStaff(filter: (u: UserAccount) => boolean): UserAccount[] {
    return dataset.users.filter((u) => u.status === 'ACTIVE' && u.role !== 'MAHASANTRI' && filter(u));
  }

  function newVerificationCode(): string {
    return crypto.randomBytes(6).toString('hex').toUpperCase();
  }

  function buildSigner(actor: UserAccount, mode: SignatureMode): LetterSigner {
    return {
      userId: actor.id,
      name: actor.fullName,
      title: signerTitleFor(actor, dataset.institution.unitName.replace(/^UPT\.\s*/i, '')),
      nip: actor.nip || actor.identityNumber || '',
      signatureDataUrl: mode === 'TTD' ? actor.signatureDataUrl ?? null : null,
    };
  }

  /** Mode tanda tangan dari permintaan; TTD hanya bila penanda tangan sudah mengunggah tanda tangan. */
  function resolveSignatureMode(actor: UserAccount, raw: unknown): { mode?: SignatureMode; error?: string } {
    const mode = raw === 'TTD' ? 'TTD' : raw === 'QR' ? 'QR' : undefined;
    if (!mode) return { error: 'Pilih bentuk tanda tangan: QR Code verifikasi atau tanda tangan asli.' };
    if (mode === 'TTD' && !actor.signatureDataUrl) {
      return { error: 'Anda belum mengunggah tanda tangan. Unggah di menu Profil, atau pilih tanda tangan QR Code.' };
    }
    return { mode };
  }

  /**
   * Penerima tombol "Kirim via WhatsApp" untuk peristiwa terakhir izin, hanya bagi pelakunya.
   * Nomor WA penerima diberikan kepada pelaku agar tautan wa.me dapat dibuat.
   */
  function buildPermitWaPlan(perm: PermissionRequest, actor: UserAccount): PermitWaPlan | null {
    const last = lastPermitWaEvent(perm);
    if (!last || last.actorId !== actor.id) return null;
    const pimpinanIds = activeStaff((u) => u.role === 'PIMPINAN').map((u) => u.id);
    const dormPengasuhIds = activeStaff((u) => u.role === 'PENGASUH' && (!u.scopeDormitoryId || u.scopeDormitoryId === perm.dormitoryId)).map((u) => u.id);
    const recipients = permitWaRecipientIds(perm, last.event, actor.id, { pimpinanIds, dormPengasuhIds }).flatMap(({ userId, kind }) => {
      const u = dataset.users.find((x) => x.id === userId);
      if (!u) return [];
      const student = kind === 'MAHASANTRI' ? dataset.students.find((s) => s.id === perm.studentId) : undefined;
      const phone = normalizeWhatsappNumber(u.phone) ?? normalizeWhatsappNumber(student?.phone);
      return [{ userId, name: u.fullName, roleLabel: kind === 'PENGASUH' ? signerTitleFor(u) : u.roleLabel, kind, phone, role: u.role, gender: u.gender ?? null }];
    });
    return recipients.length ? { event: last.event, actorName: last.actorName, actorRole: actor.role, recipients } : null;
  }

  app.get('/api/permissions/:id/whatsapp', requireAuth, (req: AuthenticatedRequest, res) => {
    const perm = dataset.permissionRequests.find((p) => p.id === req.params.id);
    if (!perm) {
      res.status(404).json({ error: 'Data perizinan tidak ditemukan.' });
      return;
    }
    res.json({ whatsapp: buildPermitWaPlan(perm, req.currentUser!) });
  });

  app.post('/api/permissions', requireAuth, requireRoles('MAHASANTRI', 'SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const student =
      actor.role === 'MAHASANTRI'
        ? dataset.students.find((s) => s.id === actor.studentId || s.userId === actor.id)
        : dataset.students.find((s) => s.id === req.body?.studentId);

    if (!student) {
      res.status(404).json({ error: 'Data mahasantri tidak ditemukan.' });
      return;
    }

    const type = sanitizePlainText(req.body?.type ?? '', 80);
    const reason = sanitizePlainText(req.body?.reason ?? '', 500);
    const destination = sanitizePlainText(req.body?.destination ?? '', 200);
    const contactDuringLeave = sanitizePlainText(req.body?.contactDuringLeave || student.phone, 40);
    const startTime = sanitizePlainText(req.body?.startTime ?? '', 40);
    const endTime = sanitizePlainText(req.body?.endTime ?? '', 40);

    if (!type || reason.length < 5 || !startTime || !endTime) {
      res.status(400).json({ error: 'Jenis izin, alasan (min 5 karakter), dan waktu mulai/selesai wajib diisi.' });
      return;
    }
    if (!Number.isFinite(Date.parse(startTime)) || !Number.isFinite(Date.parse(endTime)) || Date.parse(endTime) <= Date.parse(startTime)) {
      res.status(400).json({ error: 'Waktu kembali harus setelah waktu mulai.' });
      return;
    }

    let attachmentDataUrl: string | null = null;
    let attachmentName: string | null = null;
    if (req.body?.attachmentDataUrl) {
      const checked = validatePermissionAttachment(req.body.attachmentDataUrl, req.body.attachmentName);
      if (!checked.ok) {
        res.status(400).json({ error: checked.error });
        return;
      }
      attachmentDataUrl = checked.dataUrl;
      attachmentName = checked.fileName;
    }

    const needsLetter = requiresPermitLetter(type, startTime, endTime);
    let reviewer: UserAccount | undefined;
    if (needsLetter) {
      reviewer = eligiblePermitReviewers(dataset.users, student.gender).find((u) => u.id === req.body?.reviewerId);
      if (!reviewer) {
        res.status(400).json({
          error: `Izin lebih dari 24 jam/menginap wajib ditujukan kepada salah satu Pengasuh/${student.gender === 'PUTRI' ? 'Musyrifah' : 'Musyrif'} asrama ${student.gender === 'PUTRI' ? 'putri' : 'putra'}.`,
        });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const perm: PermissionRequest = {
      id: `perm_${crypto.randomBytes(5).toString('hex')}`,
      code: `IZN-${new Date().getFullYear()}-${String(dataset.permissionRequests.length + 1).padStart(3, '0')}`,
      studentId: student.id,
      userId: student.userId,
      studentName: student.fullName,
      nim: student.nim,
      dormitoryId: student.dormitoryId,
      floorId: student.floorId,
      type,
      reason,
      destination,
      contactDuringLeave,
      startTime,
      endTime,
      affectedActivityIds: Array.isArray(req.body?.affectedActivityIds) ? req.body.affectedActivityIds.slice(0, 10) : [],
      status: 'MENUNGGU_VERIFIKASI',
      requiresLeaderApproval: needsLetter,
      reviewerId: reviewer?.id,
      reviewerName: reviewer?.fullName,
      attachmentDataUrl,
      attachmentName,
      history: [
        {
          step: reviewer ? `Pengajuan Mahasantri → ${reviewer.fullName}` : 'Pengajuan Mahasantri',
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          decision: 'DIAJUKAN',
          note: attachmentName ? `${reason} (Lampiran: ${attachmentName})` : reason,
          timestamp: nowIso,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    dataset.permissionRequests.unshift(perm);
    if (reviewer) {
      pushNotification(reviewer.id, `Pengajuan Izin ${perm.code} menunggu pertimbangan Anda`, `${student.fullName} mengajukan ${type} (${destination || 'tanpa tujuan'}).`, 'IZIN');
    } else {
      for (const u of activeStaff((x) => x.role === 'PENGASUH' && (!x.scopeDormitoryId || x.scopeDormitoryId === student.dormitoryId))) {
        pushNotification(u.id, `Pengajuan Izin ${perm.code}`, `${student.fullName} mengajukan ${type}.`, 'IZIN');
      }
    }
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncPermissionToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, perm));
    }
    appendAudit(actor, 'PERMISSION_SUBMIT', 'PERMISSION_REQUEST', `Pengajuan ${perm.code} (${type}) oleh ${student.fullName}.`);
    res.status(201).json({ permission: perm, whatsapp: buildPermitWaPlan(perm, actor) });
  });

  app.post('/api/permissions/:id/action', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const perm = dataset.permissionRequests.find((p) => p.id === req.params.id);
    if (!perm) {
      res.status(404).json({ error: 'Data perizinan tidak ditemukan.' });
      return;
    }

    const decision = String(req.body?.decision ?? '') as PermitAction;
    if (!['DISETUJUI', 'DITOLAK', 'REKOMENDASI', 'SELESAI'].includes(decision)) {
      res.status(400).json({ error: 'Keputusan perizinan tidak valid.' });
      return;
    }
    if (!allowedPermitActions(actor, perm).includes(decision)) {
      res.status(403).json({
        error:
          actor.role === 'MUDABBIR'
            ? 'Mudabbir/Mudabbirah tidak memverifikasi izin; Anda hanya dapat mengonfirmasi kepulangan mahasantri di lantai Anda.'
            : 'Anda tidak berwenang mengambil keputusan ini pada tahap pengajuan saat ini.',
      });
      return;
    }

    const note = sanitizePlainText(req.body?.note ?? '', 300);
    if (decision === 'DITOLAK' && note.length < 5) {
      res.status(400).json({ error: 'Alasan penolakan wajib diisi (minimal 5 karakter).' });
      return;
    }
    const nowIso = new Date().toISOString();
    const previousStatus = perm.status;

    if (decision === 'DISETUJUI') {
      if (perm.requiresLeaderApproval) {
        const sig = resolveSignatureMode(actor, req.body?.signatureMode);
        if (!sig.mode) {
          res.status(400).json({ error: sig.error });
          return;
        }
        const used = new Set(dataset.permissionRequests.map((p) => p.permitLetter?.number).filter((n): n is string => Boolean(n)));
        const { number, sequence } = allocatePermitNumber(dataset.permitNumbering, nowIso, used);
        perm.permitLetter = {
          number,
          sequence,
          issuedAt: nowIso,
          signer: buildSigner(actor, sig.mode),
          signatureMode: sig.mode,
          verificationCode: newVerificationCode(),
        };
      }
      perm.status = 'DISETUJUI';
    } else if (decision === 'DITOLAK') {
      perm.status = 'DITOLAK';
    } else if (decision === 'REKOMENDASI') {
      perm.status = 'MENUNGGU_PERSETUJUAN';
      perm.recommendation = { byId: actor.id, byName: actor.fullName, note: note || 'Direkomendasikan untuk disetujui.', at: nowIso };
    } else {
      perm.status = 'SELESAI';
      perm.returnedAt = nowIso;
      perm.isLateReturn = Date.now() > Date.parse(perm.endTime);
    }

    const stepLabels: Record<PermitAction, string> = {
      DISETUJUI: perm.permitLetter && decision === 'DISETUJUI' ? `Disetujui & Surat Izin ${perm.permitLetter.number} terbit` : 'Disetujui',
      DITOLAK: 'Ditolak',
      REKOMENDASI: 'Direkomendasikan ke Mudir/Sekretaris',
      SELESAI: 'Konfirmasi kembali ke asrama',
    };
    perm.history.push({
      step: `${actor.roleLabel} · ${stepLabels[decision]}`,
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      decision: decision === 'REKOMENDASI' ? 'VERIFIKASI' : decision,
      note: note || stepLabels[decision],
      timestamp: nowIso,
    });
    perm.updatedAt = nowIso;

    // ---- Pemberitahuan
    if (decision === 'DISETUJUI') {
      if (perm.permitLetter) {
        pushNotification(perm.userId, `Surat Izin ${perm.permitLetter.number} telah terbit`, `Izin ${perm.type} Anda disetujui oleh ${actor.fullName}. Surat izin elektronik dapat dibuka di menu Perizinan.`, 'IZIN');
        const recommenderId = perm.recommendation && perm.recommendation.byId !== actor.id ? perm.recommendation.byId : undefined;
        if (recommenderId) {
          pushNotification(recommenderId, `Izin yang Anda rekomendasikan disetujui`, `${actor.fullName} menyetujui izin ${perm.code} (${perm.studentName}) yang Anda rekomendasikan. Surat Izin ${perm.permitLetter.number} telah terbit.`, 'IZIN');
        }
        const recipients = activeStaff(
          (u) =>
            u.id !== actor.id &&
            u.id !== recommenderId &&
            (u.role === 'PIMPINAN' ||
              (u.role === 'PENGASUH' && (!u.scopeDormitoryId || u.scopeDormitoryId === perm.dormitoryId)) ||
              (u.role === 'MUDABBIR' && u.scopeFloorId === perm.floorId))
        );
        for (const u of recipients) {
          pushNotification(u.id, `Izin ${perm.studentName} telah diberikan`, `${perm.studentName} (${perm.nim}) mendapat ${perm.type} s.d. ${formatDateTimeWita(perm.endTime)}. Surat Izin ${perm.permitLetter.number}, disetujui ${actor.fullName}.`, 'IZIN');
        }
      } else {
        pushNotification(perm.userId, `Izin ${perm.code} disetujui`, `${perm.type} Anda disetujui oleh ${actor.fullName}.`, 'IZIN');
        const mudabbir = activeStaff((u) => u.role === 'MUDABBIR' && u.scopeFloorId === perm.floorId);
        for (const u of mudabbir) {
          pushNotification(u.id, `Izin ${perm.studentName} disetujui`, `${perm.type} s.d. ${formatDateTimeWita(perm.endTime)}.`, 'IZIN');
        }
      }
    } else if (decision === 'DITOLAK') {
      pushNotification(perm.userId, `Izin ${perm.code} ditolak`, `${perm.type} Anda ditolak oleh ${actor.fullName}. Alasan: ${note}`, 'IZIN');
      if (previousStatus === 'MENUNGGU_PERSETUJUAN' && perm.recommendation && perm.recommendation.byId !== actor.id) {
        pushNotification(perm.recommendation.byId, `Rekomendasi izin ${perm.studentName} ditolak`, `${actor.fullName} menolak izin ${perm.code} yang Anda rekomendasikan. Alasan: ${note}`, 'IZIN');
      }
    } else if (decision === 'REKOMENDASI') {
      for (const u of activeStaff((x) => x.role === 'PIMPINAN')) {
        pushNotification(u.id, `Rekomendasi izin ${perm.code} menunggu persetujuan`, `${actor.fullName} merekomendasikan ${perm.type} untuk ${perm.studentName}.`, 'IZIN');
      }
      pushNotification(perm.userId, `Izin ${perm.code} diteruskan ke Pimpinan`, `${actor.fullName} merekomendasikan izin Anda kepada Mudir/Sekretaris Ma'had.`, 'IZIN');
    } else if (decision === 'SELESAI') {
      pushNotification(perm.userId, `Izin ${perm.code} selesai`, perm.isLateReturn ? 'Kepulangan tercatat melewati batas waktu izin.' : 'Kepulangan Anda ke asrama telah dikonfirmasi.', 'IZIN');
    }

    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncPermissionToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, perm));
    }
    appendAudit(actor, `PERMISSION_${decision}`, 'PERMISSION_REQUEST', `Perizinan ${perm.code} (${perm.studentName}) → ${perm.status}${perm.permitLetter && decision === 'DISETUJUI' ? ` · ${perm.permitLetter.number}` : ''}.`);
    res.json({ permission: perm, whatsapp: buildPermitWaPlan(perm, actor) });
  });

  app.put('/api/permit-numbering', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const format = sanitizePlainText(req.body?.format ?? '', 120);
    const formatError = validatePermitNumberFormat(format);
    if (formatError) {
      res.status(400).json({ error: formatError });
      return;
    }
    const nextNumber = Number(req.body?.nextNumber);
    const padding = Number(req.body?.padding);
    if (!Number.isInteger(nextNumber) || nextNumber < 1 || nextNumber > 99999) {
      res.status(400).json({ error: 'Nomor urut berikutnya harus bilangan bulat 1–99999.' });
      return;
    }
    if (!Number.isInteger(padding) || padding < 1 || padding > 6) {
      res.status(400).json({ error: 'Jumlah digit nomor urut harus 1–6.' });
      return;
    }
    const nowIso = new Date().toISOString();
    dataset.permitNumbering = {
      format,
      nextNumber,
      padding,
      resetYearly: req.body?.resetYearly !== false,
      // Pengaturan manual berlaku untuk tahun berjalan.
      currentYear: Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric' }).format(new Date())),
      updatedAt: nowIso,
      updatedBy: actor.fullName,
    };
    appendAudit(actor, 'PERMIT_NUMBERING_UPDATE', 'LETTER', `Format nomor Surat Izin: ${format}, nomor berikutnya ${nextNumber}.`);
    res.json({ permitNumbering: dataset.permitNumbering });
  });

  app.put('/api/profile/signature', requireAuth, requireRoles('PIMPINAN', 'PENGASUH'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    if (!canSignLetters(actor)) {
      res.status(403).json({ error: 'Tanda tangan resmi hanya dikelola oleh Pimpinan atau Pengasuh senior.' });
      return;
    }
    const raw = req.body?.signatureDataUrl;
    if (raw === null || raw === '') {
      actor.signatureDataUrl = null;
    } else if (typeof raw === 'string' && isValidSignatureImage(raw)) {
      actor.signatureDataUrl = raw;
    } else {
      res.status(400).json({ error: 'Tanda tangan harus berupa gambar PNG/JPG maksimal 300 KB.' });
      return;
    }
    actor.updatedAt = new Date().toISOString();
    appendAudit(actor, actor.signatureDataUrl ? 'SIGNATURE_UPLOADED' : 'SIGNATURE_REMOVED', 'USER', `${actor.fullName} ${actor.signatureDataUrl ? 'mengunggah' : 'menghapus'} tanda tangan elektronik.`);
    res.json({ user: actor });
  });

  /** Verifikasi keaslian surat dari QR Code (publik, data minimal). */
  app.get('/api/public/verify-letter/:code', rateLimit('verify-letter', 60, 15 * 60 * 1000), (req, res) => {
    const code = String(req.params.code ?? '').toUpperCase();
    if (!/^[A-F0-9]{8,20}$/.test(code)) {
      res.status(404).json({ error: 'Kode verifikasi tidak dikenal.' });
      return;
    }
    const maskNim = (nim: string) => (nim.length > 4 ? `${nim.slice(0, 2)}${'•'.repeat(nim.length - 4)}${nim.slice(-2)}` : nim);
    const perm = dataset.permissionRequests.find((p) => p.permitLetter?.verificationCode === code);
    if (perm?.permitLetter) {
      res.json({
        valid: true,
        kind: 'SURAT_IZIN',
        number: perm.permitLetter.number,
        type: `Surat Izin — ${perm.type}`,
        subjectName: perm.studentName,
        subjectId: maskNim(perm.nim),
        validFrom: perm.startTime,
        validUntil: perm.endTime,
        issuedAt: perm.permitLetter.issuedAt,
        signerName: perm.permitLetter.signer.name,
        signerTitle: perm.permitLetter.signer.title,
        status: perm.status,
        institution: dataset.institution.unitName,
      });
      return;
    }
    const letter = dataset.letters.find((l) => l.verificationCode === code && l.status === 'DITERBITKAN');
    if (letter) {
      res.json({
        valid: true,
        kind: 'SURAT_RESMI',
        number: letter.letterNumber,
        type: letter.type,
        subjectName: letter.studentName || letter.recipient?.to || '',
        subjectId: letter.studentNim ? maskNim(letter.studentNim) : '',
        issuedAt: letter.issuedAt,
        signerName: letter.signer?.name ?? letter.approvedBy ?? '',
        signerTitle: letter.signer?.title ?? '',
        status: letter.status,
        institution: dataset.institution.unitName,
      });
      return;
    }
    ensureFinalExamCollections(dataset);
    const transcript = dataset.finalExamTranscriptRequests.find(
      (tr) => tr.verificationCode === code && tr.status === 'DISAHKAN'
    );
    if (transcript) {
      res.json({
        valid: true,
        kind: 'SURAT_RESMI',
        number: transcript.documentNumber || '-',
        type: 'Kartu Hasil Evaluasi Akhir Pembinaan Mahasantri',
        subjectName: transcript.studentName,
        subjectId: maskNim(transcript.nim),
        issuedAt: transcript.signedAt,
        signerName: transcript.signer?.name ?? dataset.institution.leaderName,
        signerTitle: transcript.signer?.title ?? dataset.institution.leaderTitle,
        status: 'DISAHKAN',
        institution: dataset.institution.unitName,
      });
      return;
    }
    res.status(404).json({ error: 'Dokumen dengan kode verifikasi ini tidak ditemukan atau belum diterbitkan.' });
  });

  // =========================================================================
  // DISCIPLINE (EDUCATIONAL) & ACHIEVEMENTS
  // =========================================================================
  app.post('/api/discipline/violations', requireAuth, requireRoles('PENGASUH', 'PIMPINAN', 'MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const student = dataset.students.find((s) => s.id === req.body?.studentId);
    const rule = dataset.disciplineRules.find((r) => r.id === req.body?.ruleId);
    const chronology = sanitizePlainText(req.body?.chronology ?? '', 500);
    if (!student || !rule || chronology.length < 5) {
      res.status(400).json({ error: 'Mahasantri, jenis tata tertib, dan kronologi wajib diisi.' });
      return;
    }
    if (!canUserAccessStudent(actor, student)) {
      res.status(403).json({ error: 'Mahasantri berada di luar wilayah binaan Anda.' });
      return;
    }
    // Educational discipline: NEVER auto-impose sanctions solely by point calculation!
    const vio = {
      id: `vio_${crypto.randomBytes(5).toString('hex')}`,
      studentId: student.id,
      studentName: student.fullName,
      nim: student.nim,
      floorId: student.floorId,
      ruleId: rule.id,
      ruleTitle: rule.title,
      category: rule.category,
      points: rule.points,
      chronology,
      status: 'DILAPORKAN' as const,
      recordedBy: actor.fullName,
      createdAt: new Date().toISOString(),
    };
    dataset.violationRecords.unshift(vio);
    appendAudit(actor, 'VIOLATION_RECORDED', 'DISCIPLINE', `Mencatat kejadian kedisiplinan ${student.fullName} (${rule.code}).`);
    const parentWhatsapp = buildParentCoachingWaPlan(actor, student, 'KEDISIPLINAN', {
      title: `Catatan Kedisiplinan (${rule.code} — ${rule.title})`,
      note: chronology,
      recommendation: rule.guidanceNote,
      dateLabel: formatDateTimeWita(vio.createdAt),
    });
    res.status(201).json({ violation: vio, parentWhatsapp });
  });

  app.post('/api/discipline/violations/:id/followup', requireAuth, requireRoles('PIMPINAN', 'PENGASUH'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'PIMPINAN' && !isSeniorPengasuh(actor)) {
      res.status(403).json({ error: 'Tindak lanjut resmi pelanggaran hanya ditetapkan oleh Pengasuh senior atau Pimpinan.' });
      return;
    }
    const vio = dataset.violationRecords.find((v) => v.id === req.params.id);
    if (!vio) {
      res.status(404).json({ error: 'Catatan kedisiplinan tidak ditemukan.' });
      return;
    }
    const followUpDecision = sanitizePlainText(req.body?.followUpDecision ?? '', 400);
    const studentClarification = sanitizePlainText(req.body?.studentClarification ?? vio.studentClarification ?? '', 400);
    const status = ['KLARIFIKASI', 'PEMBINAAN', 'SELESAI'].includes(req.body?.status) ? req.body.status : 'PEMBINAAN';
    if (followUpDecision.length < 5) {
      res.status(400).json({ error: 'Keputusan tindak lanjut pembinaan oleh petugas wajib diisi.' });
      return;
    }
    vio.followUpDecision = followUpDecision;
    vio.studentClarification = studentClarification;
    vio.status = status;
    vio.decidedBy = actor.fullName;
    appendAudit(actor, 'DISCIPLINE_FOLLOWUP', 'DISCIPLINE', `Menetapkan tindak lanjut pembinaan ${vio.studentName} → ${status}.`);
    const student = dataset.students.find((s) => s.id === vio.studentId);
    const parentWhatsapp = buildParentCoachingWaPlan(actor, student, 'KEDISIPLINAN', {
      title: `Tindak Lanjut Kedisiplinan (${vio.ruleTitle}) — ${status}`,
      note: vio.chronology,
      recommendation: followUpDecision,
      dateLabel: formatDateTimeWita(vio.createdAt),
    });
    res.json({ violation: vio, parentWhatsapp });
  });

  app.post(
    '/api/discipline/achievements',
    requireAuth,
    requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'PIMPINAN', 'MUDABBIR', 'MAHASANTRI'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      const isSelfSubmission = actor.role === 'MAHASANTRI';
      const student = isSelfSubmission
        ? dataset.students.find((s) => s.id === actor.studentId || s.userId === actor.id)
        : dataset.students.find((s) => s.id === req.body?.studentId);
      const title = sanitizePlainText(req.body?.title ?? '', 180);
      if (!student || title.length < 3) {
        res.status(400).json({ error: 'Mahasantri dan jenis/judul prestasi wajib diisi.' });
        return;
      }
      if (!isSelfSubmission && actor.role === 'PENGASUH' && actor.scopeDormitoryId && student.dormitoryId !== actor.scopeDormitoryId) {
        res.status(403).json({ error: 'Anda hanya dapat mencatat prestasi mahasantri di asrama binaan Anda.' });
        return;
      }
      if (!isSelfSubmission && actor.role === 'MUDABBIR' && actor.scopeFloorId && student.floorId !== actor.scopeFloorId) {
        res.status(403).json({ error: 'Anda hanya dapat mencatat prestasi mahasantri pada lantai binaan Anda.' });
        return;
      }

      const validLevels = new Set<string>(ACHIEVEMENT_LEVEL_OPTIONS.map((o) => o.value).concat(['REGIONAL']));
      const rawLevel = String(req.body?.level ?? 'MAHAD').trim().toUpperCase();
      const level = (validLevels.has(rawLevel) ? rawLevel : 'MAHAD') as AchievementLevel;
      const customLevel = level === 'LAINNYA' ? sanitizePlainText(req.body?.customLevel ?? '', 80) : '';
      if (level === 'LAINNYA' && customLevel.length < 2) {
        res.status(400).json({ error: 'Mohon isi tingkat prestasi manual jika memilih opsi Lainnya.' });
        return;
      }

      const rank = sanitizePlainText(req.body?.rank ?? '', 80);
      let validatedEvidence: { fileName: string; mimeType: string; dataUrl: string } | null = null;
      if (typeof req.body?.evidenceDataUrl === 'string' && req.body.evidenceDataUrl.trim()) {
        const evidenceCheck = validateAchievementEvidenceAttachment({
          fileName: typeof req.body?.evidenceFileName === 'string' ? req.body.evidenceFileName : undefined,
          mimeType: typeof req.body?.evidenceMimeType === 'string' ? req.body.evidenceMimeType : undefined,
          dataUrl: req.body.evidenceDataUrl,
        });
        if (!evidenceCheck.ok) {
          res.status(400).json({ error: evidenceCheck.error });
          return;
        }
        validatedEvidence = {
          fileName: evidenceCheck.fileName,
          mimeType: evidenceCheck.mimeType,
          dataUrl: evidenceCheck.dataUrl,
        };
      }

      const nowIso = new Date().toISOString();
      const verificationStatus: AchievementVerificationStatus = isSelfSubmission ? 'MENUNGGU_VERIFIKASI' : 'TERVERIFIKASI';
      const ach: Achievement = {
        id: `ach_${crypto.randomBytes(5).toString('hex')}`,
        studentId: student.id,
        studentName: student.fullName,
        nim: student.nim,
        floorId: student.floorId,
        title,
        category: sanitizePlainText(req.body?.category || 'Prestasi Pembinaan', 80),
        level,
        customLevel: customLevel || undefined,
        rank: rank || undefined,
        date: sanitizePlainText(req.body?.date || todayWitaDate(), 20),
        description: sanitizePlainText(req.body?.description || '', 500),
        recordedBy: actor.fullName,
        submittedByRole: actor.role,
        evidenceFileName: validatedEvidence?.fileName,
        evidenceMimeType: validatedEvidence?.mimeType,
        evidenceDataUrl: validatedEvidence?.dataUrl,
        verificationStatus,
        verifiedBy: isSelfSubmission ? undefined : actor.id,
        verifiedByName: isSelfSubmission ? undefined : actor.fullName,
        verifiedAt: isSelfSubmission ? undefined : nowIso,
      };
      dataset.achievements.unshift(ach);
      appendAudit(
        actor,
        isSelfSubmission ? 'ACHIEVEMENT_SELF_SUBMITTED' : 'ACHIEVEMENT_RECORDED',
        'ACHIEVEMENT',
        isSelfSubmission
          ? `Mahasantri ${student.fullName} mengirim ajuan prestasi "${title}" (${formatAchievementLevel(level, customLevel)}).`
          : `Mencatat prestasi "${title}" untuk ${student.fullName}.`
      );

      if (isSelfSubmission) {
        const reviewerTargets = dataset.users.filter(
          (u) =>
            u.status === 'ACTIVE' &&
            (u.role === 'SUPER_ADMIN' ||
              u.role === 'ADMIN_OPERATOR' ||
              (u.role === 'PENGASUH' && (!u.scopeDormitoryId || u.scopeDormitoryId === student.dormitoryId)))
        );
        for (const target of reviewerTargets.slice(0, 8)) {
          dataset.notifications.unshift({
            id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
            userId: target.id,
            title: 'Ajuan Prestasi Baru dari Mahasantri',
            message: `${student.fullName} (${student.nim}) mengajukan prestasi "${title}"${rank ? ` — ${rank}` : ''} untuk diverifikasi.`,
            type: 'PEMBINAAN',
            read: false,
            createdAt: nowIso,
          });
        }
      }

      const parentWhatsapp = isSelfSubmission
        ? null
        : buildParentCoachingWaPlan(actor, student, 'PRESTASI', {
            title: `${title} (${ach.category} — Tingkat ${formatAchievementLevel(ach.level, ach.customLevel)})`,
            note: ach.description || `Ananda meraih prestasi ${title}.`,
            dateLabel: ach.date,
          });
      res.status(201).json({ achievement: ach, parentWhatsapp });
    }
  );

  app.post(
    '/api/discipline/achievements/:id/verify',
    requireAuth,
    requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      const ach = dataset.achievements.find((item) => item.id === req.params.id);
      if (!ach) {
        res.status(404).json({ error: 'Data prestasi tidak ditemukan.' });
        return;
      }
      const student = dataset.students.find((s) => s.id === ach.studentId);
      if (actor.role === 'PENGASUH' && actor.scopeDormitoryId && student && student.dormitoryId !== actor.scopeDormitoryId) {
        res.status(403).json({ error: 'Anda hanya dapat memverifikasi prestasi mahasantri di asrama binaan Anda.' });
        return;
      }
      const decision = String(req.body?.decision ?? '').toUpperCase();
      if (decision !== 'TERVERIFIKASI' && decision !== 'DITOLAK') {
        res.status(400).json({ error: 'Keputusan verifikasi harus TERVERIFIKASI atau DITOLAK.' });
        return;
      }
      const note = sanitizePlainText(req.body?.note ?? '', 300);
      const nowIso = new Date().toISOString();
      ach.verificationStatus = decision as AchievementVerificationStatus;
      ach.verifiedBy = actor.id;
      ach.verifiedByName = actor.fullName;
      ach.verifiedAt = nowIso;
      ach.verificationNote = note || undefined;

      if (student?.userId) {
        dataset.notifications.unshift({
          id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
          userId: student.userId,
          title: decision === 'TERVERIFIKASI' ? 'Prestasi Pribadi Terverifikasi' : 'Ajuan Prestasi Perlu Perbaikan',
          message:
            decision === 'TERVERIFIKASI'
              ? `Prestasi "${ach.title}" Anda telah diverifikasi oleh ${actor.fullName}.`
              : `Ajuan prestasi "${ach.title}" ditolak oleh ${actor.fullName}.${note ? ` Catatan: ${note}` : ''}`,
          type: 'PEMBINAAN',
          read: false,
          createdAt: nowIso,
        });
      }

      appendAudit(
        actor,
        decision === 'TERVERIFIKASI' ? 'ACHIEVEMENT_VERIFIED' : 'ACHIEVEMENT_REJECTED',
        'ACHIEVEMENT',
        `Memverifikasi prestasi "${ach.title}" (${ach.studentName}) → ${decision}.`
      );
      res.json({ achievement: ach });
    }
  );

  // =========================================================================
  // COACHING JOURNALS (GENERAL VS CONFIDENTIAL INDIVIDUAL)
  // =========================================================================
  app.post('/api/journals', requireAuth, requireRoles('PENGASUH', 'PIMPINAN', 'MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const journalType = req.body?.journalType === 'PENGASUHAN_INDIVIDUAL' ? 'PENGASUHAN_INDIVIDUAL' : 'UMUM_KEGIATAN';
    const topic = sanitizePlainText(req.body?.topic ?? '', 180);
    const observation = sanitizePlainText(req.body?.observation ?? '', 600);
    if (topic.length < 3 || observation.length < 5) {
      res.status(400).json({ error: 'Materi/topik dan hasil pengamatan wajib diisi.' });
      return;
    }
    const student = req.body?.studentId ? dataset.students.find((s) => s.id === req.body.studentId) : undefined;
    const jrn: CoachingJournal = {
      id: `jrn_${crypto.randomBytes(5).toString('hex')}`,
      journalType,
      confidential: journalType === 'PENGASUHAN_INDIVIDUAL',
      date: sanitizePlainText(req.body?.date || todayWitaDate(), 20),
      coachingType: sanitizePlainText(req.body?.coachingType || 'Pembinaan Harian', 80),
      authorId: actor.id,
      authorName: actor.fullName,
      authorRole: actor.role,
      floorId: sanitizePlainText(req.body?.floorId || actor.scopeFloorId || student?.floorId || 'floor_putra_1', 60),
      studentId: student?.id,
      studentName: student?.fullName,
      topic,
      observation,
      progressNote: sanitizePlainText(req.body?.progressNote || '', 500),
      obstacles: sanitizePlainText(req.body?.obstacles || '-', 400),
      recommendation: sanitizePlainText(req.body?.recommendation || '-', 400),
      createdAt: new Date().toISOString(),
    };
    dataset.coachingJournals.unshift(jrn);
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncJournalToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, jrn));
    }
    appendAudit(actor, 'JOURNAL_CREATED', 'COACHING_JOURNAL', `Menulis ${journalType} (${topic}).`);
    const parentWhatsapp = buildParentCoachingWaPlan(actor, student, 'JURNAL', {
      title: `${jrn.coachingType}: ${jrn.topic}`,
      note: [jrn.observation, jrn.progressNote ? `Perkembangan: ${jrn.progressNote}` : ''].filter(Boolean).join('\n'),
      recommendation: jrn.recommendation,
      dateLabel: jrn.date,
    });
    res.status(201).json({ journal: jrn, parentWhatsapp });
  });

  app.post('/api/journals/:id/verify', requireAuth, requireRoles('PENGASUH', 'PIMPINAN'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'PIMPINAN' && !isSeniorPengasuh(actor)) {
      res.status(403).json({ error: 'Verifikasi jurnal pembinaan hanya dilakukan oleh Pengasuh senior atau Pimpinan.' });
      return;
    }
    const jrn = dataset.coachingJournals.find((j) => j.id === req.params.id);
    if (!jrn) {
      res.status(404).json({ error: 'Jurnal tidak ditemukan.' });
      return;
    }
    jrn.verifiedBy = req.currentUser!.fullName;
    jrn.verifiedAt = new Date().toISOString();
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncJournalToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, jrn));
    }
    appendAudit(req.currentUser!, 'JOURNAL_VERIFIED', 'COACHING_JOURNAL', `Memverifikasi jurnal ${jrn.topic}.`);
    res.json({ journal: jrn });
  });

  // =========================================================================
  // PEMBINAAN KEAGAMAAN: TAHFIDZ, HALAQAH TAHSIN/KITAB, PROGRAM BAHASA, MUTABA'AH YAUMIYAH
  // =========================================================================
  const RELIGIOUS_STAFF_ROLES: SystemRole[] = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'MUDABBIR'];
  const RECORD_CORRECTION_WINDOW_MS = 24 * 60 * 60 * 1000;

  function findAccessibleStudent(actor: UserAccount, studentId: unknown): Student | undefined {
    if (typeof studentId !== 'string') return undefined;
    const student = dataset.students.find((s) => s.id === studentId);
    return student && canUserAccessStudent(actor, student) ? student : undefined;
  }

  function resolveRecordDate(input: unknown): string | null {
    const today = todayWitaDate();
    const date = input === undefined || input === '' ? today : input;
    if (!isValidIsoDate(date) || date > today) return null;
    return date;
  }

  function notifyStudentAccount(student: Student, title: string, message: string): void {
    if (!student.userId) return;
    dataset.notifications.unshift({
      id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
      userId: student.userId,
      title,
      message: sanitizePlainText(message, 400),
      type: 'PEMBINAAN',
      read: false,
      createdAt: new Date().toISOString(),
    });
  }

  /** Pencatat boleh membatalkan catatannya sendiri dalam 24 jam; Admin kapan saja. */
  function canRetractRecord(actor: UserAccount, authorId: string, createdAt: string): boolean {
    if (actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN_OPERATOR') return true;
    return authorId === actor.id && Date.now() - new Date(createdAt).getTime() <= RECORD_CORRECTION_WINDOW_MS;
  }

  app.put('/api/religious/settings', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const juz = Number(req.body?.tahfidzTargetJuz);
    const tilawah = Number(req.body?.tilawahTargetPages);
    const mufradat = Number(req.body?.mufradatWeeklyTarget);
    if (!Number.isFinite(juz) || juz < 0.5 || juz > 30) {
      res.status(400).json({ error: 'Target hafalan harus antara 0,5 hingga 30 juz.' });
      return;
    }
    if (!Number.isInteger(tilawah) || tilawah < 1 || tilawah > 30) {
      res.status(400).json({ error: 'Target tilawah harian harus 1–30 halaman.' });
      return;
    }
    if (!Number.isInteger(mufradat) || mufradat < 1 || mufradat > 500) {
      res.status(400).json({ error: 'Target mufradat mingguan harus 1–500 kosakata.' });
      return;
    }
    dataset.religiousSettings = {
      tahfidzTargetJuz: Math.round(juz * 2) / 2,
      tilawahTargetPages: tilawah,
      mufradatWeeklyTarget: mufradat,
      updatedAt: new Date().toISOString(),
      updatedBy: actor.fullName,
    };
    appendAudit(actor, 'RELIGIOUS_SETTINGS_UPDATE', 'RELIGIOUS_PROGRAM', `Target pembinaan keagamaan: ${dataset.religiousSettings.tahfidzTargetJuz} juz, tilawah ${tilawah} hlm/hari, mufradat ${mufradat}/pekan.`);
    res.json({ settings: dataset.religiousSettings });
  });

  // ---- TAHFIDZ ------------------------------------------------------------
  app.post('/api/tahfidz', requireAuth, requireRoles(...RELIGIOUS_STAFF_ROLES), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const student = findAccessibleStudent(actor, req.body?.studentId);
    if (!student) {
      res.status(403).json({ error: 'Mahasantri tidak ditemukan atau di luar cakupan pembinaan Anda.' });
      return;
    }
    const date = resolveRecordDate(req.body?.date);
    if (!date) {
      res.status(400).json({ error: 'Tanggal setoran tidak valid atau melewati hari ini.' });
      return;
    }
    const surahNumber = Number(req.body?.surahNumber);
    const ayahFrom = Number(req.body?.ayahFrom);
    const ayahTo = Number(req.body?.ayahTo);
    const rangeError = validateAyahRange(surahNumber, ayahFrom, ayahTo);
    if (rangeError) {
      res.status(400).json({ error: rangeError });
      return;
    }
    const fluencyScore = clampScore(req.body?.fluencyScore);
    const tajwidScore = clampScore(req.body?.tajwidScore);
    if (fluencyScore === null || tajwidScore === null) {
      res.status(400).json({ error: 'Nilai kelancaran dan tajwid wajib diisi dengan angka 0–100.' });
      return;
    }
    const depositType = req.body?.depositType === 'MURAJAAH' ? 'MURAJAAH' : 'ZIYADAH';
    const finalScore = computeTahfidzFinalScore(fluencyScore, tajwidScore);
    const { grade, passed } = gradeTahfidzScore(finalScore);
    const record: TahfidzRecord = {
      id: `thf_${crypto.randomBytes(6).toString('hex')}`,
      studentId: student.id,
      studentName: student.fullName,
      nim: student.nim,
      floorId: student.floorId,
      date,
      depositType,
      surahNumber,
      ayahFrom,
      ayahTo,
      fluencyScore,
      tajwidScore,
      finalScore,
      grade,
      passed,
      note: sanitizePlainText(req.body?.note ?? '', 400),
      examinerId: actor.id,
      examinerName: actor.fullName,
      createdAt: new Date().toISOString(),
    };
    dataset.tahfidzRecords.unshift(record);
    const surahName = getSurah(surahNumber)?.name ?? `Surah ${surahNumber}`;
    notifyStudentAccount(
      student,
      'Setoran hafalan tercatat',
      `${depositType === 'ZIYADAH' ? 'Ziyadah' : 'Murajaah'} ${surahName} ayat ${ayahFrom}–${ayahTo}: ${finalScore} (${grade}).`
    );
    appendAudit(actor, 'TAHFIDZ_RECORDED', 'TAHFIDZ', `Mencatat ${depositType} ${surahName} ${ayahFrom}-${ayahTo} untuk ${student.fullName} (${finalScore}).`);
    res.status(201).json({ record });
  });

  app.delete('/api/tahfidz/:id', requireAuth, requireRoles(...RELIGIOUS_STAFF_ROLES), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const idx = dataset.tahfidzRecords.findIndex((r) => r.id === req.params.id);
    const record = idx >= 0 ? dataset.tahfidzRecords[idx] : undefined;
    if (!record || !findAccessibleStudent(actor, record.studentId)) {
      res.status(404).json({ error: 'Catatan setoran tidak ditemukan.' });
      return;
    }
    if (!canRetractRecord(actor, record.examinerId, record.createdAt)) {
      res.status(403).json({ error: 'Pembatalan hanya oleh penyimak dalam 24 jam, atau oleh Admin.' });
      return;
    }
    dataset.tahfidzRecords.splice(idx, 1);
    appendAudit(actor, 'TAHFIDZ_RETRACTED', 'TAHFIDZ', `Membatalkan setoran ${record.studentName} (surah ${record.surahNumber}:${record.ayahFrom}-${record.ayahTo}).`);
    res.json({ ok: true });
  });

  // ---- HALAQAH TAHSIN & KAJIAN KITAB -----------------------------------------
  function resolveHalaqahPayload(
    actor: UserAccount,
    body: Record<string, unknown>,
    dormitoryId: string
  ): { error: string } | { value: Pick<HalaqahGroup, 'name' | 'programType' | 'subject' | 'teacherId' | 'teacherName' | 'schedule' | 'members'> } {
    const name = sanitizePlainText(String(body.name ?? ''), 120);
    const subject = sanitizePlainText(String(body.subject ?? ''), 160);
    if (name.length < 3 || subject.length < 3) return { error: 'Nama halaqah dan materi/kitab wajib diisi.' };
    const teacher = dataset.users.find((u) => u.id === body.teacherId);
    if (!teacher || teacher.status !== 'ACTIVE' || !['PENGASUH', 'MUDABBIR', 'ADMIN_OPERATOR', 'SUPER_ADMIN'].includes(teacher.role)) {
      return { error: 'Pengampu harus akun Pengasuh/Musyrif atau Mudabbir yang aktif.' };
    }
    const memberIds = Array.isArray(body.memberStudentIds) ? Array.from(new Set(body.memberStudentIds.map(String))) : [];
    if (memberIds.length === 0) return { error: 'Pilih minimal satu anggota halaqah.' };
    if (memberIds.length > 60) return { error: 'Satu halaqah maksimal 60 anggota.' };
    const members: HalaqahGroup['members'] = [];
    for (const id of memberIds) {
      const stu = dataset.students.find((s) => s.id === id);
      if (!stu || stu.dormitoryId !== dormitoryId || !canUserAccessStudent(actor, stu)) {
        return { error: 'Seluruh anggota harus mahasantri dari asrama halaqah ini dan dalam cakupan Anda.' };
      }
      members.push({ studentId: stu.id, studentName: stu.fullName, nim: stu.nim });
    }
    return {
      value: {
        name,
        programType: body.programType === 'KAJIAN_KITAB' ? 'KAJIAN_KITAB' : 'TAHSIN',
        subject,
        teacherId: teacher.id,
        teacherName: teacher.fullName,
        schedule: sanitizePlainText(String(body.schedule ?? ''), 160),
        members,
      },
    };
  }

  app.post('/api/halaqah/groups', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const dormitoryId = String(req.body?.dormitoryId ?? actor.scopeDormitoryId ?? '');
    if (!dataset.dormitories.some((d) => d.id === dormitoryId) || !canManageHalaqahGroup(actor, dormitoryId)) {
      res.status(403).json({ error: 'Asrama tidak valid atau di luar kewenangan Anda.' });
      return;
    }
    const parsed = resolveHalaqahPayload(actor, req.body ?? {}, dormitoryId);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const nowIso = new Date().toISOString();
    const group: HalaqahGroup = {
      id: `hlq_${crypto.randomBytes(6).toString('hex')}`,
      ...parsed.value,
      dormitoryId,
      active: true,
      createdById: actor.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    dataset.halaqahGroups.unshift(group);
    appendAudit(actor, 'HALAQAH_CREATED', 'HALAQAH', `Membentuk ${group.name} (${group.members.length} anggota, pengampu ${group.teacherName}).`);
    res.status(201).json({ group });
  });

  app.put('/api/halaqah/groups/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const group = dataset.halaqahGroups.find((g) => g.id === req.params.id);
    if (!group || !canManageHalaqahGroup(actor, group.dormitoryId)) {
      res.status(404).json({ error: 'Halaqah tidak ditemukan atau di luar kewenangan Anda.' });
      return;
    }
    const parsed = resolveHalaqahPayload(actor, req.body ?? {}, group.dormitoryId);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    Object.assign(group, parsed.value, {
      active: req.body?.active === false ? false : true,
      updatedAt: new Date().toISOString(),
    });
    appendAudit(actor, 'HALAQAH_UPDATED', 'HALAQAH', `Memperbarui ${group.name} (${group.members.length} anggota, ${group.active ? 'aktif' : 'nonaktif'}).`);
    res.json({ group });
  });

  app.post('/api/halaqah/groups/:id/meetings', requireAuth, requireRoles(...RELIGIOUS_STAFF_ROLES), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const group = dataset.halaqahGroups.find((g) => g.id === req.params.id);
    if (!group || !canRecordHalaqahMeeting(actor, group)) {
      res.status(403).json({ error: 'Hanya pengampu, Pengasuh asrama terkait, atau Admin yang dapat mencatat pertemuan.' });
      return;
    }
    if (!group.active) {
      res.status(400).json({ error: 'Halaqah sudah dinonaktifkan.' });
      return;
    }
    const date = resolveRecordDate(req.body?.date);
    if (!date) {
      res.status(400).json({ error: 'Tanggal pertemuan tidak valid atau melewati hari ini.' });
      return;
    }
    const material = sanitizePlainText(req.body?.material ?? '', 200);
    if (material.length < 3) {
      res.status(400).json({ error: 'Materi/bab pertemuan wajib diisi.' });
      return;
    }
    const incoming = Array.isArray(req.body?.entries) ? (req.body.entries as Array<Record<string, unknown>>) : [];
    const allowedAttendance: HalaqahAttendance[] = ['HADIR', 'IZIN', 'SAKIT', 'ALPA'];
    const entries: HalaqahMeeting['entries'] = [];
    for (const member of group.members) {
      const raw = incoming.find((e) => e.studentId === member.studentId) ?? {};
      const attendance = allowedAttendance.includes(raw.attendance as HalaqahAttendance) ? (raw.attendance as HalaqahAttendance) : 'ALPA';
      const hasScore = raw.score !== undefined && raw.score !== null && raw.score !== '';
      const score = attendance === 'HADIR' && hasScore ? clampScore(raw.score) : null;
      if (attendance === 'HADIR' && hasScore && score === null) {
        res.status(400).json({ error: `Nilai ${member.studentName} harus angka 0–100.` });
        return;
      }
      entries.push({
        studentId: member.studentId,
        studentName: member.studentName,
        attendance,
        score,
        note: sanitizePlainText(String(raw.note ?? ''), 200),
      });
    }
    const meeting: HalaqahMeeting = {
      id: `hlm_${crypto.randomBytes(6).toString('hex')}`,
      groupId: group.id,
      date,
      meetingNumber: dataset.halaqahMeetings.filter((m) => m.groupId === group.id).length + 1,
      material,
      entries,
      generalNote: sanitizePlainText(req.body?.generalNote ?? '', 400),
      recordedById: actor.id,
      recordedByName: actor.fullName,
      createdAt: new Date().toISOString(),
    };
    dataset.halaqahMeetings.unshift(meeting);
    appendAudit(actor, 'HALAQAH_MEETING_RECORDED', 'HALAQAH', `Mencatat pertemuan ke-${meeting.meetingNumber} ${group.name}: ${material}.`);
    res.status(201).json({ meeting });
  });

  // ---- PROGRAM BAHASA ARAB & INGGRIS -----------------------------------------
  app.post('/api/language/records', requireAuth, requireRoles(...RELIGIOUS_STAFF_ROLES), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const student = findAccessibleStudent(actor, req.body?.studentId);
    if (!student) {
      res.status(403).json({ error: 'Mahasantri tidak ditemukan atau di luar cakupan pembinaan Anda.' });
      return;
    }
    const date = resolveRecordDate(req.body?.date);
    if (!date) {
      res.status(400).json({ error: 'Tanggal tidak valid atau melewati hari ini.' });
      return;
    }
    const recordType = req.body?.recordType === 'PELANGGARAN_ZONA' ? 'PELANGGARAN_ZONA' : 'SETORAN_MUFRADAT';
    const language = req.body?.language === 'INGGRIS' ? 'INGGRIS' : 'ARAB';
    const vocabulary = sanitizePlainText(req.body?.vocabulary ?? '', 800);
    let wordCount = 0;
    let score: number | null = null;
    if (recordType === 'SETORAN_MUFRADAT') {
      wordCount = Number(req.body?.wordCount);
      if (!Number.isInteger(wordCount) || wordCount < 1 || wordCount > 200) {
        res.status(400).json({ error: 'Jumlah kosakata disetor harus 1–200.' });
        return;
      }
      const hasScore = req.body?.score !== undefined && req.body?.score !== null && req.body?.score !== '';
      score = hasScore ? clampScore(req.body.score) : null;
      if (hasScore && score === null) {
        res.status(400).json({ error: 'Nilai setoran harus angka 0–100.' });
        return;
      }
    } else if (vocabulary.length < 3) {
      res.status(400).json({ error: 'Uraian pelanggaran zona berbahasa wajib diisi.' });
      return;
    }
    const record: LanguageRecord = {
      id: `lng_${crypto.randomBytes(6).toString('hex')}`,
      studentId: student.id,
      studentName: student.fullName,
      nim: student.nim,
      floorId: student.floorId,
      language,
      recordType,
      date,
      wordCount,
      vocabulary,
      score,
      note: sanitizePlainText(req.body?.note ?? '', 300),
      recordedById: actor.id,
      recordedByName: actor.fullName,
      createdAt: new Date().toISOString(),
    };
    dataset.languageRecords.unshift(record);
    appendAudit(
      actor,
      recordType === 'SETORAN_MUFRADAT' ? 'MUFRADAT_RECORDED' : 'LANGUAGE_ZONE_VIOLATION',
      'LANGUAGE_PROGRAM',
      recordType === 'SETORAN_MUFRADAT'
        ? `Mencatat setoran ${wordCount} kosakata ${language} untuk ${student.fullName}.`
        : `Mencatat pelanggaran zona ${language} untuk ${student.fullName}.`
    );
    res.status(201).json({ record });
  });

  app.delete('/api/language/records/:id', requireAuth, requireRoles(...RELIGIOUS_STAFF_ROLES), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const idx = dataset.languageRecords.findIndex((r) => r.id === req.params.id);
    const record = idx >= 0 ? dataset.languageRecords[idx] : undefined;
    if (!record || !findAccessibleStudent(actor, record.studentId)) {
      res.status(404).json({ error: 'Catatan tidak ditemukan.' });
      return;
    }
    if (!canRetractRecord(actor, record.recordedById, record.createdAt)) {
      res.status(403).json({ error: 'Pembatalan hanya oleh pencatat dalam 24 jam, atau oleh Admin.' });
      return;
    }
    dataset.languageRecords.splice(idx, 1);
    appendAudit(actor, 'LANGUAGE_RECORD_RETRACTED', 'LANGUAGE_PROGRAM', `Membatalkan catatan bahasa ${record.studentName} (${record.date}).`);
    res.json({ ok: true });
  });

  app.post('/api/language/levels', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const student = findAccessibleStudent(actor, req.body?.studentId);
    if (!student) {
      res.status(403).json({ error: 'Mahasantri tidak ditemukan atau di luar cakupan pembinaan Anda.' });
      return;
    }
    const language = req.body?.language === 'INGGRIS' ? 'INGGRIS' : 'ARAB';
    const level = ['MUBTADI', 'MUTAWASSITH', 'MUTAQADDIM'].includes(req.body?.level) ? req.body.level : null;
    if (!level) {
      res.status(400).json({ error: 'Level bahasa tidak valid.' });
      return;
    }
    const assignment: LanguageLevelAssignment = {
      id: `lvl_${crypto.randomBytes(6).toString('hex')}`,
      studentId: student.id,
      language,
      level,
      note: sanitizePlainText(req.body?.note ?? '', 300),
      assessedById: actor.id,
      assessedByName: actor.fullName,
      assessedAt: new Date().toISOString(),
    };
    dataset.languageLevels = dataset.languageLevels.filter((l) => !(l.studentId === student.id && l.language === language));
    dataset.languageLevels.unshift(assignment);
    appendAudit(actor, 'LANGUAGE_LEVEL_SET', 'LANGUAGE_PROGRAM', `Menetapkan level ${language} ${student.fullName}: ${level}.`);
    res.json({ level: assignment });
  });

  // ---- MUTABA'AH YAUMIYAH -------------------------------------------------
  app.put('/api/mutabaah', requireAuth, requireRoles('MAHASANTRI'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const student = dataset.students.find((s) => s.id === actor.studentId || s.userId === actor.id);
    if (!student) {
      res.status(404).json({ error: 'Data mahasantri untuk akun ini belum terhubung.' });
      return;
    }
    const today = todayWitaDate();
    const date = req.body?.date ?? today;
    if (!isMutabaahDateEditable(date, today)) {
      res.status(400).json({ error: 'Mutaba’ah hanya dapat diisi untuk hari ini dan dua hari sebelumnya.' });
      return;
    }
    const rawPrayers = (req.body?.prayers ?? {}) as Record<string, unknown>;
    const prayers = Object.fromEntries(PRAYER_KEYS.map((k) => [k, normalizePrayerStatus(rawPrayers[k])])) as Record<
      (typeof PRAYER_KEYS)[number],
      MutabaahPrayerStatus
    >;
    const tilawahPages = Number(req.body?.tilawahPages ?? 0);
    if (!Number.isInteger(tilawahPages) || tilawahPages < 0 || tilawahPages > 604) {
      res.status(400).json({ error: 'Jumlah halaman tilawah harus 0–604.' });
      return;
    }
    const base = {
      prayers,
      tilawahPages,
      qiyamulLail: req.body?.qiyamulLail === true,
      dhuha: req.body?.dhuha === true,
      puasaSunnah: req.body?.puasaSunnah === true,
      dzikirPagi: req.body?.dzikirPagi === true,
      dzikirPetang: req.body?.dzikirPetang === true,
    };
    const nowIso = new Date().toISOString();
    const scorePercent = computeMutabaahScore(base, dataset.religiousSettings.tilawahTargetPages);
    const note = sanitizePlainText(req.body?.note ?? '', 300);
    const existing = dataset.mutabaahEntries.find((e) => e.studentId === student.id && e.date === date);
    let entry: MutabaahEntry;
    if (existing) {
      // Pengisian ulang membatalkan paraf peninjau agar perubahan ditinjau kembali.
      Object.assign(existing, base, { note, scorePercent, updatedAt: nowIso });
      delete existing.reviewedById;
      delete existing.reviewedByName;
      delete existing.reviewNote;
      delete existing.reviewedAt;
      entry = existing;
    } else {
      entry = {
        id: `mtb_${crypto.randomBytes(6).toString('hex')}`,
        studentId: student.id,
        studentName: student.fullName,
        floorId: student.floorId,
        date,
        ...base,
        note,
        scorePercent,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      dataset.mutabaahEntries.unshift(entry);
    }
    appendAudit(actor, 'MUTABAAH_SUBMITTED', 'MUTABAAH', `Mengisi mutaba’ah ${date} (skor ${scorePercent}%).`);
    res.json({ entry });
  });

  app.post('/api/mutabaah/:id/review', requireAuth, requireRoles(...RELIGIOUS_STAFF_ROLES), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const entry = dataset.mutabaahEntries.find((e) => e.id === req.params.id);
    const student = entry ? findAccessibleStudent(actor, entry.studentId) : undefined;
    if (!entry || !student) {
      res.status(404).json({ error: 'Lembar mutaba’ah tidak ditemukan atau di luar cakupan Anda.' });
      return;
    }
    entry.reviewedById = actor.id;
    entry.reviewedByName = actor.fullName;
    entry.reviewNote = sanitizePlainText(req.body?.reviewNote ?? '', 300);
    entry.reviewedAt = new Date().toISOString();
    if (entry.reviewNote) {
      notifyStudentAccount(student, 'Catatan mutaba’ah dari pembina', `${entry.date}: ${entry.reviewNote}`);
    }
    appendAudit(actor, 'MUTABAAH_REVIEWED', 'MUTABAAH', `Meninjau mutaba’ah ${entry.studentName} tanggal ${entry.date}.`);
    res.json({ entry });
  });

  // =========================================================================
  // COACHING EVALUATION & LHPM WORKFLOW
  // =========================================================================
  app.put('/api/evaluations/indicators', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const incoming = Array.isArray(req.body?.indicators) ? req.body.indicators : [];
    const check = validateIndicatorWeights(incoming);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }
    dataset.evaluationIndicators = incoming;
    appendAudit(req.currentUser!, 'UPDATE_EVALUATION_INDICATORS', 'EVALUATION', 'Memperbarui bobot indikator evaluasi (total 100%).');
    res.json({ indicators: dataset.evaluationIndicators });
  });

  app.post('/api/evaluations/save', requireAuth, requireRoles('PENGASUH', 'PIMPINAN'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const studentId = String(req.body?.studentId ?? '');
    const student = dataset.students.find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Mahasantri tidak ditemukan.' });
      return;
    }
    if (!canUserAccessStudent(actor, student)) {
      res.status(403).json({ error: 'Mahasantri berada di luar wilayah pembinaan Anda.' });
      return;
    }

    let record = dataset.evaluationRecords.find((e) => e.studentId === studentId);
    if (record && !canEditEvaluationRecord(actor.role, record.status)) {
      res.status(403).json({ error: 'Evaluasi sudah diverifikasi/difinalisasi dan terkunci. Diperlukan pembukaan kembali oleh Admin/Super Admin.' });
      return;
    }

    const rawScores = (req.body?.scores ?? {}) as Record<string, number | null>;
    const sanitizedScores: Record<string, number | null> = {};
    for (const ind of dataset.evaluationIndicators) {
      const v = rawScores[ind.id];
      sanitizedScores[ind.id] = v === null || v === undefined || String(v) === '' ? null : Math.max(0, Math.min(100, Number(v)));
    }

    const calc = calculateWeightedEvaluation(dataset.evaluationIndicators, sanitizedScores);
    const dorm = dataset.dormitories.find((d) => d.id === student.dormitoryId);
    const room = dataset.rooms.find((r) => r.id === student.roomId);
    const fac = dataset.faculties.find((f) => f.id === student.facultyId);
    const prodi = dataset.studyPrograms.find((p) => p.id === student.studyProgramId);

    // Compute actual attendance summary from attendances collection
    const stuAtt = dataset.attendances.filter((a) => a.studentId === student.id);
    const hadir = stuAtt.filter((a) => a.status === 'HADIR').length;
    const terlambat = stuAtt.filter((a) => a.status === 'TERLAMBAT').length;
    const izin = stuAtt.filter((a) => a.status === 'IZIN').length;
    const sakit = stuAtt.filter((a) => a.status === 'SAKIT').length;
    const alpa = stuAtt.filter((a) => a.status === 'ALPA').length;
    const total = stuAtt.length;
    const percentage = total > 0 ? Math.round(((hadir + terlambat) / total) * 100) : 0;

    if (!record) {
      record = {
        id: `eval_${student.id}`,
        studentId: student.id,
        userId: student.userId,
        studentName: student.fullName,
        nim: student.nim,
        dormitoryName: dorm?.name || '-',
        floorId: student.floorId,
        roomNumber: room?.roomNumber || '-',
        facultyName: fac?.name || '-',
        studyProgramName: prodi?.name || '-',
        periodId: 'per_2025_1',
        periodName: dataset.institution.activePeriod,
        scores: sanitizedScores,
        finalScore: calc.finalScore,
        predicate: calc.predicate,
        attendanceSummary: { hadir, terlambat, izin, sakit, alpa, percentage },
        publicNote: sanitizePlainText(req.body?.publicNote || '', 800),
        recommendation: sanitizePlainText(req.body?.recommendation || '', 600),
        status: 'DRAFT',
        updatedAt: new Date().toISOString(),
      };
      dataset.evaluationRecords.unshift(record);
    } else {
      record.scores = sanitizedScores;
      record.finalScore = calc.finalScore;
      record.predicate = calc.predicate;
      record.attendanceSummary = { hadir, terlambat, izin, sakit, alpa, percentage };
      record.publicNote = sanitizePlainText(req.body?.publicNote ?? record.publicNote, 800);
      record.recommendation = sanitizePlainText(req.body?.recommendation ?? record.recommendation, 600);
      record.updatedAt = new Date().toISOString();
    }

    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncEvaluationToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, record!));
    }
    appendAudit(actor, 'EVALUATION_SAVED', 'EVALUATION', `Menyimpan evaluasi ${student.fullName} (Nilai: ${calc.finalScore ?? 'Belum Dinilai'}).`);
    const parentWhatsapp =
      record.publicNote || record.recommendation
        ? buildParentCoachingWaPlan(actor, student, 'EVALUASI', {
            title: `Evaluasi Pembinaan (${record.periodName}) — Nilai ${record.finalScore ?? '-'} (${record.predicate})`,
            note: record.publicNote || `Capaian evaluasi periode ${record.periodName}: ${record.finalScore ?? '-'} (${record.predicate}).`,
            recommendation: record.recommendation,
            dateLabel: formatDateTimeWita(record.updatedAt),
          })
        : null;
    res.json({ evaluation: record, parentWhatsapp });
  });

  app.post('/api/evaluations/:id/transition', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'PIMPINAN'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const ev = dataset.evaluationRecords.find((e) => e.id === req.params.id);
    if (!ev) {
      res.status(404).json({ error: 'Catatan evaluasi tidak ditemukan.' });
      return;
    }
    const nextStatus = req.body?.nextStatus as EvaluationStatus;
    if (!canTransitionEvaluationStatus(actor, ev.status, nextStatus)) {
      res.status(403).json({
        error:
          nextStatus === 'DRAFT'
            ? 'Pembukaan kembali kunci evaluasi ke status Draf hanya dapat dilakukan oleh Admin Operator atau Super Admin.'
            : `Anda tidak berwenang mengubah status evaluasi dari ${ev.status} menjadi ${nextStatus}.`,
      });
      return;
    }
    if (nextStatus !== 'DRAFT' && ev.finalScore === null) {
      res.status(400).json({ error: 'Evaluasi yang belum dinilai tidak dapat diverifikasi atau dipublikasikan.' });
      return;
    }

    ev.status = nextStatus;
    if (nextStatus === 'TERVERIFIKASI') ev.verifierName = actor.fullName;
    if (nextStatus === 'FINAL' || nextStatus === 'DIPUBLIKASIKAN') ev.approverName = actor.fullName;
    ev.updatedAt = new Date().toISOString();

    if (nextStatus === 'DIPUBLIKASIKAN') {
      dataset.notifications.unshift({
        id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
        userId: ev.userId,
        title: 'LHPM Anda Telah Dipublikasikan',
        message: `Laporan Hasil Pembinaan Mahasantri periode ${ev.periodName} kini dapat dilihat dan diunduh.`,
        type: 'EVALUASI',
        read: false,
        createdAt: new Date().toISOString(),
      });
    }

    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncEvaluationToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, ev));
    }
    appendAudit(
      actor,
      nextStatus === 'DRAFT' ? 'EVALUATION_UNLOCKED_TO_DRAFT' : `EVALUATION_${nextStatus}`,
      'EVALUATION',
      nextStatus === 'DRAFT'
        ? `Kunci evaluasi ${ev.studentName} dibuka kembali ke Draf oleh ${actor.fullName}.`
        : `Status LHPM ${ev.studentName} diubah menjadi ${nextStatus}.`
    );
    res.json({ evaluation: ev });
  });

  // =========================================================================
  // UJIAN AKHIR MAHASANTRI & DATA WISUDA
  // =========================================================================
  const recomputeAllFinalExamScores = (nowIso: string) => {
    ensureFinalExamCollections(dataset, nowIso);
    const activeSubjectIds = new Set(dataset.finalExamSubjects.map((s) => s.id));
    dataset.finalExamScores = dataset.finalExamScores.map((rec) => {
      const stu = dataset.students.find((s) => s.id === rec.studentId);
      const cleanedScores: Record<string, number | null> = {};
      for (const [subjId, val] of Object.entries(rec.scores || {})) {
        if (activeSubjectIds.has(subjId)) cleanedScores[subjId] = val;
      }
      return buildFinalExamScoreRecord({
        id: rec.id,
        student: stu ?? {
          id: rec.studentId,
          fullName: rec.studentName,
          nim: rec.nim,
        },
        scores: cleanedScores,
        subjects: dataset.finalExamSubjects,
        updatedBy: rec.updatedBy,
        updatedByName: rec.updatedByName,
        updatedAt: rec.updatedAt || nowIso,
      });
    });
  };

  app.post(
    '/api/final-exams/subjects',
    requireAuth,
    requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      const nowIso = new Date().toISOString();
      ensureFinalExamCollections(dataset, nowIso);
      const name = sanitizePlainText(req.body?.name ?? '', 120);
      if (name.length < 2) {
        res.status(400).json({ error: 'Nama mata ujian wajib diisi (minimal 2 karakter).' });
        return;
      }
      const duplicate = dataset.finalExamSubjects.some(
        (s) => s.name.trim().toLowerCase() === name.trim().toLowerCase()
      );
      if (duplicate) {
        res.status(409).json({ error: `Mata ujian "${name}" sudah terdaftar.` });
        return;
      }
      const parsedPassing = parseExamScoreInput(req.body?.passingScore);
      if (!parsedPassing.ok) {
        res.status(400).json({ error: parsedPassing.error });
        return;
      }
      const passingScore = parsedPassing.value === null ? FINAL_EXAM_PASSING_SCORE : parsedPassing.value;
      const maxOrder = dataset.finalExamSubjects.reduce((acc, s) => Math.max(acc, s.order || 0), 0);
      const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 24);
      const newSubj: FinalExamSubject = {
        id: `exam_${slug || 'mapel'}_${crypto.randomBytes(3).toString('hex')}`,
        name,
        code: sanitizePlainText(req.body?.code || slug.slice(0, 8).toUpperCase() || 'UJIAN', 20),
        passingScore,
        active: req.body?.active !== false,
        order: maxOrder + 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      dataset.finalExamSubjects.push(newSubj);
      recomputeAllFinalExamScores(nowIso);
      appendAudit(actor, 'FINAL_EXAM_SUBJECT_ADDED', 'FINAL_EXAM', `Menambahkan mata ujian akhir "${name}" (batas lulus ${passingScore}).`);
      res.status(201).json({ subject: newSubj, subjects: dataset.finalExamSubjects });
    }
  );

  app.put(
    '/api/final-exams/subjects/:id',
    requireAuth,
    requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      const nowIso = new Date().toISOString();
      ensureFinalExamCollections(dataset, nowIso);
      const subj = dataset.finalExamSubjects.find((s) => s.id === req.params.id);
      if (!subj) {
        res.status(404).json({ error: 'Mata ujian tidak ditemukan.' });
        return;
      }
      if (typeof req.body?.name === 'string') {
        const nextName = sanitizePlainText(req.body.name, 120);
        if (nextName.length < 2) {
          res.status(400).json({ error: 'Nama mata ujian minimal 2 karakter.' });
          return;
        }
        const dup = dataset.finalExamSubjects.some(
          (s) => s.id !== subj.id && s.name.trim().toLowerCase() === nextName.trim().toLowerCase()
        );
        if (dup) {
          res.status(409).json({ error: `Mata ujian "${nextName}" sudah terdaftar.` });
          return;
        }
        subj.name = nextName;
      }
      if (typeof req.body?.code === 'string' && req.body.code.trim()) {
        subj.code = sanitizePlainText(req.body.code, 20).toUpperCase();
      }
      if (req.body?.passingScore !== undefined) {
        const parsed = parseExamScoreInput(req.body.passingScore);
        if (!parsed.ok || parsed.value === null) {
          res.status(400).json({ error: !parsed.ok ? parsed.error : 'Standar kelulusan harus berupa angka 0–100.' });
          return;
        }
        subj.passingScore = parsed.value;
      }
      if (typeof req.body?.active === 'boolean') {
        const activeCountAfter = dataset.finalExamSubjects.filter((s) =>
          s.id === subj.id ? req.body.active : s.active
        ).length;
        if (activeCountAfter === 0) {
          res.status(400).json({ error: 'Minimal harus terdapat 1 mata ujian aktif.' });
          return;
        }
        subj.active = req.body.active;
      }
      if (typeof req.body?.order === 'number' && Number.isFinite(req.body.order)) {
        subj.order = Math.max(1, Math.round(req.body.order));
      }
      subj.updatedAt = nowIso;
      recomputeAllFinalExamScores(nowIso);
      appendAudit(actor, 'FINAL_EXAM_SUBJECT_UPDATED', 'FINAL_EXAM', `Memperbarui mata ujian akhir "${subj.name}" (aktif: ${subj.active}, batas lulus: ${subj.passingScore}).`);
      res.json({ subject: subj, subjects: dataset.finalExamSubjects });
    }
  );

  app.delete(
    '/api/final-exams/subjects/:id',
    requireAuth,
    requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      const nowIso = new Date().toISOString();
      ensureFinalExamCollections(dataset, nowIso);
      const idx = dataset.finalExamSubjects.findIndex((s) => s.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Mata ujian tidak ditemukan.' });
        return;
      }
      if (dataset.finalExamSubjects.length <= 1) {
        res.status(400).json({ error: 'Tidak dapat menghapus mata ujian terakhir. Minimal harus ada 1 mata ujian.' });
        return;
      }
      const [removed] = dataset.finalExamSubjects.splice(idx, 1);
      if (!dataset.finalExamSubjects.some((s) => s.active)) {
        dataset.finalExamSubjects[0].active = true;
      }
      recomputeAllFinalExamScores(nowIso);
      appendAudit(actor, 'FINAL_EXAM_SUBJECT_DELETED', 'FINAL_EXAM', `Menghapus mata ujian akhir "${removed.name}".`);
      res.json({ removedId: removed.id, subjects: dataset.finalExamSubjects });
    }
  );

  app.put(
    '/api/final-exams/scores/:studentId',
    requireAuth,
    requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      const nowIso = new Date().toISOString();
      ensureFinalExamCollections(dataset, nowIso);
      const student = dataset.students.find((s) => s.id === req.params.studentId);
      if (!student) {
        res.status(404).json({ error: 'Mahasantri tidak ditemukan.' });
        return;
      }
      const incoming = req.body?.scores;
      if (!incoming || typeof incoming !== 'object') {
        res.status(400).json({ error: 'Data nilai mata ujian tidak valid.' });
        return;
      }
      const existing = dataset.finalExamScores.find((r) => r.studentId === student.id);
      const mergedScores: Record<string, number | null> = { ...(existing?.scores ?? {}) };
      for (const subj of dataset.finalExamSubjects) {
        if (Object.prototype.hasOwnProperty.call(incoming, subj.id)) {
          const parsed = parseExamScoreInput(incoming[subj.id]);
          if (!parsed.ok) {
            res.status(400).json({ error: `Nilai "${subj.name}": ${parsed.error}` });
            return;
          }
          mergedScores[subj.id] = parsed.value;
        }
      }
      const nextRec: FinalExamScoreRecord = buildFinalExamScoreRecord({
        id: existing?.id ?? `exrec_${student.id}`,
        student,
        scores: mergedScores,
        subjects: dataset.finalExamSubjects,
        updatedBy: actor.id,
        updatedByName: actor.fullName,
        updatedAt: nowIso,
      });
      const existingIdx = dataset.finalExamScores.findIndex((r) => r.studentId === student.id);
      if (existingIdx >= 0) {
        dataset.finalExamScores[existingIdx] = nextRec;
      } else {
        dataset.finalExamScores.unshift(nextRec);
      }
      appendAudit(
        actor,
        'FINAL_EXAM_SCORE_SAVED',
        'FINAL_EXAM',
        `Menyimpan nilai ujian akhir ${student.fullName} (${student.nim}) — rata-rata ${nextRec.averageScore ?? '-'} (${nextRec.predicate || 'Belum Dinilai'}).`
      );
      res.json({ record: nextRec });
    }
  );

  app.post(
    '/api/final-exams/scores/import',
    requireAuth,
    requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      const nowIso = new Date().toISOString();
      ensureFinalExamCollections(dataset, nowIso);
      const rawRows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      if (rawRows.length === 0) {
        res.status(400).json({ error: 'Tidak ada baris nilai yang dikirim untuk diimpor.' });
        return;
      }

      const byId = new Map(dataset.students.map((s) => [s.id, s]));
      const byNim = new Map(dataset.students.map((s) => [s.nim.trim().toLowerCase(), s]));
      const validSubjectIds = new Set(dataset.finalExamSubjects.map((s) => s.id));

      let savedCount = 0;
      const skipped: string[] = [];

      for (const row of rawRows) {
        const student =
          (typeof row?.studentId === 'string' && byId.get(row.studentId)) ||
          (typeof row?.nim === 'string' && byNim.get(row.nim.trim().toLowerCase()));
        if (!student) {
          skipped.push(String(row?.nim || row?.studentId || 'Tanpa NIM'));
          continue;
        }
        const existingIdx = dataset.finalExamScores.findIndex((r) => r.studentId === student.id);
        const existing = existingIdx >= 0 ? dataset.finalExamScores[existingIdx] : undefined;
        const mergedScores: Record<string, number | null> = { ...(existing?.scores ?? {}) };
        const incomingScores = row?.scores && typeof row.scores === 'object' ? row.scores : {};
        for (const [subjId, rawVal] of Object.entries(incomingScores)) {
          if (!validSubjectIds.has(subjId)) continue;
          const parsed = parseExamScoreInput(rawVal);
          if (parsed.ok) mergedScores[subjId] = parsed.value;
        }
        const nextRec = buildFinalExamScoreRecord({
          id: existing?.id ?? `exrec_${student.id}`,
          student,
          scores: mergedScores,
          subjects: dataset.finalExamSubjects,
          updatedBy: actor.id,
          updatedByName: actor.fullName,
          updatedAt: nowIso,
        });
        if (existingIdx >= 0) {
          dataset.finalExamScores[existingIdx] = nextRec;
        } else {
          dataset.finalExamScores.unshift(nextRec);
        }
        savedCount += 1;
      }

      appendAudit(
        actor,
        'FINAL_EXAM_SCORES_IMPORTED',
        'FINAL_EXAM',
        `Mengimpor nilai ujian akhir melalui Excel: ${savedCount} mahasantri tersimpan, ${skipped.length} dilewati.`
      );
      res.json({ savedCount, skippedCount: skipped.length, skipped });
    }
  );

  // =========================================================================
  // PENGESAHAN DOKUMEN RESMI HASIL EVALUASI AKHIR (MAHASANTRI -> MUDIR)
  // =========================================================================
  app.post(
    '/api/final-exams/transcript-requests',
    requireAuth,
    requireRoles('MAHASANTRI', 'ALUMNI'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      const nowIso = new Date().toISOString();
      ensureFinalExamCollections(dataset, nowIso);
      const student = dataset.students.find((s) => s.id === actor.studentId || s.userId === actor.id);
      if (!student) {
        res.status(404).json({ error: 'Data mahasantri Anda tidak ditemukan pada sistem.' });
        return;
      }
      const scoreRec = dataset.finalExamScores.find((r) => r.studentId === student.id);
      const evaluation = evaluateStudentFinalExam(dataset.finalExamSubjects, scoreRec?.scores ?? {});
      if (evaluation.averageScore === null) {
        res.status(400).json({
          error: 'Nilai evaluasi akhir Anda belum tersedia. Pengajuan pengesahan dapat dilakukan setelah nilai diterbitkan oleh pengelola Ma’had.',
        });
        return;
      }

      const facultyName = dataset.faculties.find((f) => f.id === student.facultyId)?.name ?? '-';
      const studyProgramName = dataset.studyPrograms.find((p) => p.id === student.studyProgramId)?.name ?? '-';
      const dormitoryName = dataset.dormitories.find((d) => d.id === student.dormitoryId)?.name ?? '-';

      const canonicalUsers = deduplicateUsers(dataset.users, BOOTSTRAP_SUPER_ADMIN_EMAIL);
      const mudir = findPrimaryMudir(canonicalUsers);
      const mudirContact: MudirContactInfo = mudir
        ? {
            userId: mudir.id,
            name: mudir.fullName,
            title: signerTitleFor(mudir, dataset.institution.unitName.replace(/^UPT\.\s*/i, '')),
            nip: mudir.nip || mudir.identityNumber || dataset.institution.leaderNip,
            phone: normalizeWhatsappNumber(mudir.phone),
            gender: mudir.gender ?? null,
          }
        : {
            name: dataset.institution.leaderName,
            title: dataset.institution.leaderTitle,
            nip: dataset.institution.leaderNip,
            phone: normalizeWhatsappNumber(dataset.institution.phone),
          };

      const existingIdx = dataset.finalExamTranscriptRequests.findIndex((r) => r.studentId === student.id);
      const existing = existingIdx >= 0 ? dataset.finalExamTranscriptRequests[existingIdx] : undefined;
      if (existing && existing.status === 'MENUNGGU_PENGESAHAN') {
        res.json({ request: existing, mudirContact, alreadyPending: true });
        return;
      }

      const nextRequest: FinalExamTranscriptRequest = {
        id: existing?.id ?? `khe_req_${student.id}`,
        studentId: student.id,
        userId: student.userId || actor.id,
        nim: student.nim,
        studentName: student.fullName,
        gender: student.gender,
        cohort: student.cohort || '-',
        facultyName,
        studyProgramName,
        dormitoryName,
        status: 'MENUNGGU_PENGESAHAN',
        requestedAt: nowIso,
        requestedBy: actor.id,
        requestedByName: actor.fullName,
        averageScore: evaluation.averageScore,
        predicate: evaluation.predicate,
        passedAll: evaluation.passedAll,
        scoreUpdatedAt: scoreRec?.updatedAt || nowIso,
        documentNumber: existing?.documentNumber,
        verificationCode: undefined,
        signatureMode: undefined,
        signer: undefined,
        signedAt: undefined,
        rejectedAt: undefined,
        rejectedByName: undefined,
        rejectionNote: undefined,
        updatedAt: nowIso,
      };

      if (existingIdx >= 0) {
        dataset.finalExamTranscriptRequests[existingIdx] = nextRequest;
      } else {
        dataset.finalExamTranscriptRequests.unshift(nextRequest);
      }

      const mudirTargets = canonicalUsers.filter((u) => u.status === 'ACTIVE' && isMudirAccount(u));
      for (const target of mudirTargets) {
        dataset.notifications.unshift({
          id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
          userId: target.id,
          title: 'Permohonan Pengesahan Kartu Hasil Evaluasi Akhir',
          message: sanitizePlainText(
            `${student.fullName} (${student.nim}) mengajukan pengesahan tanda tangan resmi Kartu Hasil Evaluasi Akhir Pembinaan (Rata-rata ${evaluation.averageScore}, ${evaluation.predicate || '-'}).`,
            400
          ),
          type: 'SURAT',
          read: false,
          createdAt: nowIso,
        });
      }

      appendAudit(
        actor,
        'TRANSCRIPT_SIGNATURE_REQUESTED',
        'FINAL_EXAM',
        `${student.fullName} (${student.nim}) mengajukan pengesahan tanda tangan resmi Mudir untuk Kartu Hasil Evaluasi Akhir.`
      );
      res.status(201).json({ request: nextRequest, mudirContact });
    }
  );

  app.post(
    '/api/final-exams/transcript-requests/sign',
    requireAuth,
    requireRoles('PIMPINAN'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      if (!isMudirAccount(actor)) {
        res.status(403).json({
          error: 'Pengesahan tanda tangan resmi Kartu Hasil Evaluasi Akhir hanya dapat dilakukan melalui akun Mudir Ma’had.',
        });
        return;
      }
      const nowIso = new Date().toISOString();
      ensureFinalExamCollections(dataset, nowIso);

      const { mode, error: sigError } = resolveSignatureMode(actor, req.body?.signatureMode);
      if (sigError || !mode) {
        res.status(400).json({ error: sigError || 'Mode tanda tangan tidak valid.' });
        return;
      }

      const rawIds: unknown[] = Array.isArray(req.body?.requestIds) ? req.body.requestIds : [];
      const targetIds = Array.from(
        new Set(rawIds.map((id) => String(id ?? '').trim()).filter(Boolean))
      );
      if (targetIds.length === 0) {
        res.status(400).json({ error: 'Pilih minimal satu permohonan mahasantri yang akan disahkan.' });
        return;
      }

      const signer = buildSigner(actor, mode);
      const signedItems: FinalExamTranscriptRequest[] = [];

      for (const reqId of targetIds) {
        const idx = dataset.finalExamTranscriptRequests.findIndex((r) => r.id === reqId);
        if (idx < 0) continue;
        const item = dataset.finalExamTranscriptRequests[idx];
        if (item.status === 'DISAHKAN') continue;

        const scoreRec = dataset.finalExamScores.find((r) => r.studentId === item.studentId);
        const evaluation = evaluateStudentFinalExam(dataset.finalExamSubjects, scoreRec?.scores ?? {});
        const docNumber =
          item.documentNumber ||
          generateTranscriptDocumentNumber(
            dataset.finalExamTranscriptRequests,
            dataset.institution.activeCoachingYear
          );
        const code = newVerificationCode();

        const updated: FinalExamTranscriptRequest = {
          ...item,
          status: 'DISAHKAN',
          averageScore: evaluation.averageScore,
          predicate: evaluation.predicate,
          passedAll: evaluation.passedAll,
          scoreUpdatedAt: scoreRec?.updatedAt || nowIso,
          documentNumber: docNumber,
          verificationCode: code,
          signatureMode: mode,
          signer,
          signedAt: nowIso,
          rejectedAt: undefined,
          rejectedByName: undefined,
          rejectionNote: undefined,
          updatedAt: nowIso,
        };
        dataset.finalExamTranscriptRequests[idx] = updated;
        signedItems.push(updated);

        const targetUserId =
          item.userId || dataset.students.find((s) => s.id === item.studentId)?.userId;
        if (targetUserId) {
          dataset.notifications.unshift({
            id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
            userId: targetUserId,
            title: 'Dokumen Hasil Evaluasi Akhir Telah Disahkan Mudir',
            message: sanitizePlainText(
              `Kartu Hasil Evaluasi Akhir Anda (No. ${docNumber}) telah ditandatangani resmi oleh ${actor.fullName} dan siap diunduh pada menu Ujian Akhir & Wisuda.`,
              400
            ),
            type: 'SURAT',
            read: false,
            createdAt: nowIso,
          });
        }
      }

      if (signedItems.length === 0) {
        res.status(400).json({ error: 'Tidak ada permohonan menunggu pengesahan pada daftar yang dipilih.' });
        return;
      }

      appendAudit(
        actor,
        'TRANSCRIPT_SIGNED_BY_MUDIR',
        'FINAL_EXAM',
        `Mudir ${actor.fullName} mengesahkan ${signedItems.length} dokumen Kartu Hasil Evaluasi Akhir (${mode === 'TTD' ? 'Tanda Tangan Asli' : 'QR Code Verifikasi'}).`
      );
      res.json({ signedCount: signedItems.length, requests: signedItems });
    }
  );

  app.post(
    '/api/final-exams/transcript-requests/:id/reject',
    requireAuth,
    requireRoles('PIMPINAN'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.currentUser!;
      if (!isMudirAccount(actor)) {
        res.status(403).json({
          error: 'Penolakan atau pengembalian pengajuan pengesahan hanya dapat dilakukan oleh Mudir Ma’had.',
        });
        return;
      }
      const nowIso = new Date().toISOString();
      ensureFinalExamCollections(dataset, nowIso);
      const idx = dataset.finalExamTranscriptRequests.findIndex((r) => r.id === req.params.id);
      if (idx < 0) {
        res.status(404).json({ error: 'Permohonan pengesahan dokumen tidak ditemukan.' });
        return;
      }
      const note = sanitizePlainText(req.body?.note ?? '', 300);
      const item = dataset.finalExamTranscriptRequests[idx];
      const updated: FinalExamTranscriptRequest = {
        ...item,
        status: 'DITOLAK',
        rejectedAt: nowIso,
        rejectedByName: actor.fullName,
        rejectionNote: note || 'Perlu pengecekan ulang data nilai oleh admin Ma’had.',
        updatedAt: nowIso,
      };
      dataset.finalExamTranscriptRequests[idx] = updated;

      const targetUserId =
        item.userId || dataset.students.find((s) => s.id === item.studentId)?.userId;
      if (targetUserId) {
        dataset.notifications.unshift({
          id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
          userId: targetUserId,
          title: 'Pengajuan Pengesahan Dokumen Nilai Dikembalikan',
          message: sanitizePlainText(
            `Pengajuan pengesahan Kartu Hasil Evaluasi Akhir Anda dikembalikan oleh ${actor.fullName}. Catatan: ${updated.rejectionNote}`,
            400
          ),
          type: 'SURAT',
          read: false,
          createdAt: nowIso,
        });
      }

      appendAudit(
        actor,
        'TRANSCRIPT_REJECTED_BY_MUDIR',
        'FINAL_EXAM',
        `Mudir ${actor.fullName} mengembalikan pengajuan pengesahan KHE ${item.studentName} (${item.nim}).`
      );
      res.json({ request: updated });
    }
  );

  // =========================================================================
  // LETTERS & CORRESPONDENCE
  // =========================================================================
  function readRecipient(body: Record<string, unknown> | undefined) {
    const r = (body?.recipient ?? {}) as Record<string, unknown>;
    return {
      to: sanitizePlainText(String(r.to ?? ''), 160),
      institution: sanitizePlainText(String(r.institution ?? ''), 160),
      place: sanitizePlainText(String(r.place ?? ''), 80),
    };
  }

  app.post('/api/letters', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    if (!isSystemAdminRole(actor.role) && actor.role !== 'PIMPINAN' && !isSeniorPengasuh(actor)) {
      res.status(403).json({ error: 'Pembuatan dan pencatatan surat resmi hanya dilakukan oleh Admin, Pimpinan, atau Pengasuh senior.' });
      return;
    }
    const direction: LetterRecord['direction'] = req.body?.direction === 'MASUK' ? 'MASUK' : 'KELUAR';
    const type = direction === 'MASUK' ? INCOMING_LETTER_TYPE : sanitizePlainText(req.body?.type ?? '', 120);
    const subject = sanitizePlainText(req.body?.subject ?? '', 220);
    const catalog = getOfficialLetterType(type);

    if (direction !== 'MASUK' && !catalog) {
      res.status(400).json({ error: 'Jenis surat tidak dikenal.' });
      return;
    }
    if (subject.length < 5) {
      res.status(400).json({ error: 'Perihal surat wajib diisi (minimal 5 karakter).' });
      return;
    }

    let student: Student | undefined;
    if (req.body?.studentId) {
      student = dataset.students.find((s) => s.id === req.body.studentId);
      if (!student) {
        res.status(404).json({ error: 'Mahasantri tidak ditemukan.' });
        return;
      }
      if (!canUserAccessStudent(actor, student)) {
        res.status(403).json({ error: 'Mahasantri berada di luar wilayah binaan Anda.' });
        return;
      }
    }
    if (catalog?.requiresStudent && !student) {
      res.status(400).json({ error: `${type} wajib dikaitkan dengan seorang mahasantri.` });
      return;
    }

    const recipient = readRecipient(req.body);
    if (direction === 'KELUAR' && catalog?.layout === 'DINAS' && recipient.to.length < 3) {
      res.status(400).json({ error: 'Tujuan surat (Kepada Yth.) wajib diisi.' });
      return;
    }

    const rawManualNumber = sanitizePlainText(req.body?.letterNumber ?? '', 120);
    const manualNumber = direction === 'MASUK' || canManageLetterNumbering(actor.role) ? rawManualNumber : '';
    if (direction === 'MASUK' && !isValidManualLetterNumber(manualNumber)) {
      res.status(400).json({ error: 'Nomor surat masuk wajib diisi sesuai surat aslinya.' });
      return;
    }
    if (manualNumber && !isValidManualLetterNumber(manualNumber)) {
      res.status(400).json({ error: 'Nomor surat tidak valid (3–120 karakter).' });
      return;
    }

    const letter: LetterRecord = {
      id: `ltr_${crypto.randomBytes(5).toString('hex')}`,
      direction,
      // Penomoran surat resmi dikelola oleh Admin Operator / Super Admin; boleh menyusul sebelum diterbitkan.
      letterNumber: manualNumber,
      type,
      subject,
      requesterId: actor.id,
      requesterName: sanitizePlainText((direction === 'MASUK' && req.body?.requesterName) || actor.fullName, 160),
      status: 'DIAJUKAN',
      createdAt: new Date().toISOString(),
      ...(student ? { studentId: student.id, studentName: student.fullName, studentNim: student.nim } : {}),
      ...(direction === 'KELUAR' && recipient.to ? { recipient } : {}),
      ...(direction !== 'MASUK' ? { body: sanitizePlainText(req.body?.body ?? '', 4000) } : {}),
      ...(direction === 'KELUAR' ? { attachmentNote: sanitizePlainText(req.body?.attachmentNote || '-', 80) } : {}),
    };
    dataset.letters.unshift(letter);
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncLetterToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, letter));
    }
    appendAudit(actor, 'LETTER_CREATED', 'LETTER', `Mengajukan/mencatat ${type}: ${subject}.`);
    res.status(201).json({ letter });
  });

  app.patch('/api/letters/:id/number', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const letter = dataset.letters.find((l) => l.id === req.params.id);
    if (!letter) {
      res.status(404).json({ error: 'Dokumen surat tidak ditemukan.' });
      return;
    }
    if (letter.status === 'DITERBITKAN' || letter.status === 'DIBATALKAN') {
      res.status(400).json({ error: 'Nomor surat tidak dapat diubah setelah diterbitkan atau dibatalkan.' });
      return;
    }
    const manualNumber = sanitizePlainText(req.body?.letterNumber ?? '', 120);
    if (!isValidManualLetterNumber(manualNumber)) {
      res.status(400).json({ error: 'Nomor surat tidak valid (minimal 3 karakter dan bukan nomor draf sistem).' });
      return;
    }
    letter.letterNumber = manualNumber;
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncLetterToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, letter));
    }
    appendAudit(actor, 'LETTER_NUMBERED', 'LETTER', `Admin mengisi nomor surat ${manualNumber} pada ${letter.type}.`);
    res.json({ letter });
  });

  app.post('/api/letters/:id/status', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const letter = dataset.letters.find((l) => l.id === req.params.id);
    if (!letter) {
      res.status(404).json({ error: 'Dokumen surat tidak ditemukan.' });
      return;
    }
    const status = req.body?.status;
    if (!['DIVERIFIKASI', 'DISETUJUI', 'DITERBITKAN', 'DIBATALKAN'].includes(status)) {
      res.status(400).json({ error: 'Status surat tidak valid.' });
      return;
    }
    if (letter.status === 'DITERBITKAN' || letter.status === 'DIBATALKAN') {
      res.status(400).json({ error: 'Surat yang sudah diterbitkan/dibatalkan tidak dapat diubah lagi.' });
      return;
    }
    if (!isSystemAdminRole(actor.role) && actor.role !== 'PIMPINAN' && !isSeniorPengasuh(actor)) {
      res.status(403).json({ error: 'Anda tidak berwenang memproses status surat resmi.' });
      return;
    }

    if (status === 'DISETUJUI' && actor.role !== 'PIMPINAN') {
      res.status(403).json({ error: 'Persetujuan surat resmi hanya dapat diberikan oleh Pimpinan (Mudir atau Sekretaris).' });
      return;
    }

    // Nomor surat resmi dari Kampus hanya diisi/diperbarui oleh Admin Operator / Super Admin.
    if (typeof req.body?.letterNumber === 'string' && req.body.letterNumber.trim() && canManageLetterNumbering(actor.role)) {
      const manualNumber = sanitizePlainText(req.body.letterNumber, 120);
      if (!isValidManualLetterNumber(manualNumber)) {
        res.status(400).json({ error: 'Nomor surat tidak valid (3–120 karakter).' });
        return;
      }
      letter.letterNumber = manualNumber;
    }

    const isIncoming = letter.direction === 'MASUK';
    const catalog = getOfficialLetterType(letter.type);
    if (status === 'DITERBITKAN') {
      if (isIncoming) {
        res.status(400).json({ error: 'Surat masuk cukup diverifikasi/didisposisikan, tidak diterbitkan.' });
        return;
      }
      if (!canSignLetters(actor)) {
        res.status(403).json({ error: 'Surat resmi hanya dapat diterbitkan dan ditandatangani oleh Pimpinan atau Pengasuh senior.' });
        return;
      }
      if (letter.status !== 'DISETUJUI' && actor.role !== 'PIMPINAN') {
        res.status(400).json({ error: 'Dokumen resmi hanya dapat diterbitkan setelah melalui persetujuan Pimpinan.' });
        return;
      }
      if (!isValidManualLetterNumber(letter.letterNumber)) {
        res.status(400).json({ error: 'Nomor surat belum diisi oleh Admin. Minta akun Admin mengisi nomor surat terlebih dahulu sebelum diterbitkan.' });
        return;
      }
      const sig = resolveSignatureMode(actor, req.body?.signatureMode);
      if (!sig.mode) {
        res.status(400).json({ error: sig.error });
        return;
      }
      letter.signatureMode = sig.mode;
      letter.signer = buildSigner(actor, sig.mode);
      letter.verificationCode = newVerificationCode();
      letter.issuedAt = new Date().toISOString();
    }

    letter.status = status;
    if (req.body?.dispositionNote) letter.dispositionNote = sanitizePlainText(req.body.dispositionNote, 300);
    if (status === 'DISETUJUI' || status === 'DITERBITKAN') {
      letter.approvedBy = actor.fullName;
    }

    let parentWhatsapp: ParentCoachingWaPlan | null = null;
    if (status === 'DITERBITKAN') {
      const student = letter.studentId ? dataset.students.find((s) => s.id === letter.studentId) : undefined;
      if (student?.userId && (catalog?.visibleToStudent || letter.direction === 'PENGAJUAN_MAHASANTRI')) {
        pushNotification(student.userId, `${letter.type} telah terbit`, `Nomor ${letter.letterNumber}. Surat dapat dibuka di menu Administrasi Persuratan.`, 'SURAT');
      }
      if (catalog?.notifyAllStaff) {
        for (const u of activeStaff((x) => x.id !== actor.id)) {
          pushNotification(u.id, `${letter.type}: ${letter.studentName ?? ''}`.trim(), `${letter.type} nomor ${letter.letterNumber} untuk ${letter.studentName ?? '-'} (${letter.studentNim ?? '-'}) telah diterbitkan oleh ${actor.fullName}.`, 'SURAT');
        }
      }
      if (student) {
        parentWhatsapp = buildParentLetterWaPlan(letter, student, {
          fullName: actor.fullName,
          roleLabel: actor.roleLabel,
        });
      }
    } else if (status === 'DIBATALKAN' && letter.direction === 'PENGAJUAN_MAHASANTRI' && letter.requesterId) {
      pushNotification(letter.requesterId, `Pengajuan ${letter.type} tidak dapat diproses`, letter.dispositionNote || 'Pengajuan surat dibatalkan oleh petugas.', 'SURAT');
    }

    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncLetterToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, letter));
    }
    appendAudit(actor, `LETTER_${status}`, 'LETTER', `Surat ${letter.letterNumber || letter.type} → ${status}.`);
    res.json({ letter, parentWhatsapp });
  });

  // =========================================================================
  // ANNOUNCEMENTS & NOTIFICATIONS
  // =========================================================================
  app.post('/api/announcements', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR'), (req: AuthenticatedRequest, res) => {
    const actor = req.currentUser!;
    const title = sanitizePlainText(req.body?.title ?? '', 180);
    const content = sanitizePlainText(req.body?.content ?? '', 2500);
    const targetAudience = req.body?.targetAudience || 'SEMUA_PENGGUNA';
    const isPublic = targetAudience === 'PUBLIK' && (actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN_OPERATOR' || actor.role === 'PIMPINAN');

    if (title.length < 3 || content.length < 5) {
      res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
      return;
    }

    const ann: Announcement = {
      id: `ann_${crypto.randomBytes(5).toString('hex')}`,
      title,
      content,
      category: (['UMUM', 'KEGIATAN', 'ASRAMA', 'EVALUASI', 'DARURAT'].includes(req.body?.category) ? req.body.category : 'UMUM'),
      targetAudience: actor.role === 'MUDABBIR' ? 'LANTAI_TERTENTU' : targetAudience,
      targetFloorId: actor.role === 'MUDABBIR' ? actor.scopeFloorId : req.body?.targetFloorId,
      isPublic,
      createdBy: actor.id,
      createdByName: actor.fullName,
      createdAt: new Date().toISOString(),
    };
    dataset.announcements.unshift(ann);
    dataset.notifications.unshift({
      id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
      userId: 'ALL',
      title: `Pengumuman: ${title}`,
      message: content.slice(0, 140),
      type: 'PENGUMUMAN',
      read: false,
      createdAt: new Date().toISOString(),
    });
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncAnnouncementToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, ann, actor.uid || actor.id));
    }
    appendAudit(actor, 'ANNOUNCEMENT_PUBLISHED', 'ANNOUNCEMENT', `Menerbitkan pengumuman "${title}" (Target: ${ann.targetAudience}).`);
    res.status(201).json({ announcement: ann });
  });

  app.delete('/api/announcements/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR'), (req: AuthenticatedRequest, res) => {
    const idx = dataset.announcements.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pengumuman tidak ditemukan.' });
      return;
    }
    const [removed] = dataset.announcements.splice(idx, 1);
    appendAudit(req.currentUser!, 'ANNOUNCEMENT_DELETED', 'ANNOUNCEMENT', `Menghapus pengumuman "${removed.title}".`);
    res.json({ ok: true });
  });

  app.post('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const ntf = dataset.notifications.find((n) => n.id === req.params.id);
    if (ntf) ntf.read = true;
    res.json({ ok: true });
  });

  // =========================================================================
  // MODE PEMELIHARAAN (KHUSUS SUPER ADMIN)
  // =========================================================================
  app.put('/api/admin/maintenance', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    const active = req.body?.active === true;
    const nowIso = new Date().toISOString();
    const actor = req.currentUser!;
    dataset.maintenance = buildMaintenanceState(active, req.body?.message, actor.fullName, nowIso);
    appendAudit(
      actor,
      active ? 'MAINTENANCE_ON' : 'MAINTENANCE_OFF',
      'SYSTEM',
      active
        ? `Super Admin mengaktifkan Mode Pemeliharaan: "${dataset.maintenance.message}".`
        : 'Super Admin menonaktifkan Mode Pemeliharaan; seluruh pengguna dapat kembali masuk.'
    );
    // Simpan segera (disk + cloud) agar status tetap berlaku setelah redeploy,
    // dan bagikan ke salinan server lain lewat catatan kecil di cloud.
    persistAllState(true);
    publishMaintenanceToCloud();
    res.json({ ok: true, maintenance: dataset.maintenance });
  });

  // =========================================================================
  // DATA PROTECTION LOCK, BACKUP RESTORE & SAFE DEMO OPERATIONS (SUPER ADMIN)
  // =========================================================================
  app.patch('/api/admin/data-protection', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    const locked = Boolean(req.body?.locked);
    const nowIso = new Date().toISOString();
    dataset.dataProtection = {
      locked,
      lockedAt: nowIso,
      lockedBy: req.currentUser!.fullName,
      note: locked
        ? 'Akun Super Admin, seluruh akun terdaftar, data pembinaan, serta logo dan gambar website dikunci aman.'
        : 'Kunci proteksi dibuka sementara oleh Super Admin.',
    };
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() => syncSystemMetaToCloud(FIREBASE_RUNTIME_CONFIG, fbToken, dataset, adminPasscodeRecord));
    }
    appendAudit(
      req.currentUser!,
      locked ? 'LOCK_DATA_PROTECTION' : 'UNLOCK_DATA_PROTECTION',
      'SYSTEM',
      locked
        ? 'Super Admin mengaktifkan Kunci Proteksi Akun, Data Pembinaan & Media Website.'
        : 'Super Admin membuka sementara Kunci Proteksi Data.'
    );
    res.json({ ok: true, dataProtection: dataset.dataProtection });
  });

  /** Pulihkan hash kata sandi dari berkas cadangan; hanya entri yang valid. */
  function restoreCredentialMaps(raw: unknown): number {
    const creds = raw as { userPasswordRecords?: unknown; pendingRegistrationPasswords?: unknown } | undefined;
    const valid = (v: unknown): v is PasswordHashRecord =>
      Boolean(v) && typeof (v as PasswordHashRecord).salt === 'string' && /^[0-9a-f]{16,256}$/.test((v as PasswordHashRecord).hash ?? '');
    let count = 0;
    const apply = (source: unknown, target: Map<string, PasswordHashRecord>) => {
      if (!source || typeof source !== 'object') return;
      for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
        if (key.length <= 200 && valid(value)) {
          target.set(key, { salt: value.salt, hash: value.hash });
          count++;
        }
      }
    };
    apply(creds?.userPasswordRecords, userPasswordRecords);
    apply(creds?.pendingRegistrationPasswords, pendingRegistrationPasswords);
    return count;
  }

  app.get('/api/admin/export-backup', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    const exportedAt = new Date().toISOString();
    const isSilentAuto = String(req.query?.silent || '') === '1';
    if (!isSilentAuto) {
      appendAudit(
        req.currentUser!,
        'EXPORT_BACKUP',
        'SYSTEM',
        `Super Admin mengunduh cadangan JSON penuh (${dataset.users.length} akun, ${dataset.students.length} mahasantri, ${dataset.attendances.length} presensi).`
      );
    }
    res.json(buildFullBackup(req.currentUser!.fullName, exportedAt));
  });

  app.get('/api/admin/storage-status', requireAuth, requireRoles('SUPER_ADMIN'), (_req: AuthenticatedRequest, res) => {
    const overview = buildStorageOverview({
      local: getLocalStoreDiagnostics(),
      cloud: cloudStore.status,
      nightly: nightlyBackup.status,
      loadedFromDiskOnBoot: Boolean(localPersisted),
      pendingLocalWrite: Boolean(localPersistTimer),
      auditLogs: dataset.auditLogs,
      counts: {
        users: dataset.users.length,
        students: dataset.students.length,
        attendances: dataset.attendances.length,
      },
    });
    res.json({
      storage: cloudStore.status,
      nightlyBackup: nightlyBackup.status,
      overview,
    });
  });

  app.post('/api/admin/nightly-backup/run', requireAuth, requireRoles('SUPER_ADMIN'), async (req: AuthenticatedRequest, res) => {
    if (!nightlyBackup.status.configured) {
      res.status(409).json({ error: 'Cadangan otomatis belum diatur di server ini.', nightlyBackup: nightlyBackup.status });
      return;
    }
    const status = await nightlyBackup.runNow();
    appendAudit(req.currentUser!, 'NIGHTLY_BACKUP_RUN', 'SYSTEM', 'Super Admin menjalankan cadangan otomatis secara manual.');
    const failed = status.lastResults.filter((r) => !r.ok);
    if (failed.length) {
      res.status(502).json({ error: failed.map((r) => r.message).join(' '), nightlyBackup: status });
      return;
    }
    res.json({ ok: true, nightlyBackup: status });
  });

  app.post('/api/admin/storage-status/retry', requireAuth, requireRoles('SUPER_ADMIN'), async (_req: AuthenticatedRequest, res) => {
    if (!cloudStore.blocksWrites) {
      res.json({ ok: true, storage: cloudStore.status });
      return;
    }
    const result = await cloudStore.retryBoot<PersistedStorePayload>(true);
    if (result === 'FAILED') {
      res.status(503).json({ error: cloudStore.status.lastError || 'Data cloud belum bisa dibaca.', storage: cloudStore.status });
      return;
    }
    if (result) {
      const restored = normalizePersistedPayload({ ...result.payload, savedAt: result.savedAt });
      if (restored) applyPersistedPayload(restored);
    }
    fullCloudHydrated = true;
    persistAllState();
    res.json({ ok: true, storage: cloudStore.status });
  });

  app.post('/api/admin/storage-status/save', requireAuth, requireRoles('SUPER_ADMIN'), async (req: AuthenticatedRequest, res) => {
    if (!cloudStore.enabled) {
      res.status(409).json({ error: cloudStore.status.reason || 'Penyimpanan permanen cloud belum aktif di server ini.', storage: cloudStore.status });
      return;
    }
    appendAudit(req.currentUser!, 'CLOUD_STORE_SAVE', 'SYSTEM', 'Super Admin menyimpan salinan lengkap data ke Cloud Firestore secara manual.');
    writeLocalStoreNow();
    const ok = await cloudStore.saveNow();
    if (!ok) {
      const paused = cloudStore.status.quotaPausedUntil;
      res.status(502).json({
        error: paused
          ? `Kuota harian Firestore habis. Penyimpanan otomatis dilanjutkan setelah kuota pulih (${formatDateTimeWita(paused)}).`
          : cloudStore.status.lastError || 'Gagal menyimpan ke cloud.',
        storage: cloudStore.status,
      });
      return;
    }
    res.json({ ok: true, storage: cloudStore.status });
  });

  app.post('/api/admin/restore-backup', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    const incoming = req.body?.dataset as Partial<SimahadDataset> | undefined;
    if (!incoming || !incoming.institution || !Array.isArray(incoming.users) || !Array.isArray(incoming.students)) {
      res.status(400).json({ error: 'Format berkas cadangan JSON SIMA’HAD tidak valid.' });
      return;
    }
    const baseEmpty = createEmptyDataset();
    const restored: SimahadDataset = {
      ...baseEmpty,
      ...incoming,
      institution: { ...baseEmpty.institution, ...incoming.institution },
      users: incoming.users,
      students: incoming.students,
      dormitories: Array.isArray(incoming.dormitories) && incoming.dormitories.length > 0 ? incoming.dormitories : baseEmpty.dormitories,
      floors: Array.isArray(incoming.floors) && incoming.floors.length > 0 ? incoming.floors : baseEmpty.floors,
      rooms: Array.isArray(incoming.rooms) && incoming.rooms.length > 0 ? incoming.rooms : baseEmpty.rooms,
      dataProtection: buildDefaultDataProtection(),
      // Mode Pemeliharaan mengikuti keputusan Super Admin saat ini, bukan isi berkas cadangan.
      maintenance: dataset.maintenance ?? null,
    };
    dataset = enforceCoreProtectionInvariants(restored, BOOTSTRAP_SUPER_ADMIN_EMAIL);
    const restoredCredentials = restoreCredentialMaps(req.body?.credentials);
    const fbToken = extractFirebaseIdToken(req);
    if (fbToken) {
      runCloudSyncBg(() =>
        pushAllCoreRecordsToCloud(
          FIREBASE_RUNTIME_CONFIG,
          fbToken,
          req.currentUser!.uid || req.currentUser!.id,
          dataset,
          userPasswordRecords,
          adminPasscodeRecord
        )
      );
    }
    appendAudit(
      req.currentUser!,
      'RESTORE_BACKUP',
      'SYSTEM',
      `Super Admin memulihkan cadangan data (${dataset.users.length} akun, ${dataset.students.length} mahasantri) dengan proteksi data tetap terkunci.`
    );
    res.json({ ok: true, usersCount: dataset.users.length, studentsCount: dataset.students.length, restoredCredentials });
  });

  app.post('/api/admin/cloud-push-all', requireAuth, requireRoles('SUPER_ADMIN'), async (req: AuthenticatedRequest, res) => {
    const fbToken = extractFirebaseIdToken(req);
    if (!fbToken) {
      res.status(400).json({
        error: 'Sesi Firebase Cloud diperlukan untuk sinkronisasi penuh. Silakan masuk menggunakan akun Google Super Admin terlebih dahulu.',
      });
      return;
    }
    const result = await pushAllCoreRecordsToCloud(
      FIREBASE_RUNTIME_CONFIG,
      fbToken,
      req.currentUser!.uid || req.currentUser!.id,
      dataset,
      userPasswordRecords,
      adminPasscodeRecord
    );
    appendAudit(
      req.currentUser!,
      'CLOUD_SYNC_ALL',
      'SYSTEM',
      `Sinkronisasi penuh ke Firebase Cloud selesai (${result.syncedUsers} akun, ${result.syncedStudents} mahasantri, ${result.syncedReports} laporan fasilitas).`
    );
    res.json({ ok: true, ...result });
  });

  app.post('/api/admin/seed-demo', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    if (!DEMO_DATA_ENABLED || IS_PROD) {
      res.status(403).json({ error: 'Mode simulasi data demonstrasi hanya tersedia pada lingkungan pengembangan.' });
      return;
    }
    const demoSeed = createSyntheticDemoDataset(QR_TOKEN_SECRET);
    const added = mergeSyntheticDemoData(dataset, demoSeed);
    dataset = enforceCoreProtectionInvariants(dataset, BOOTSTRAP_SUPER_ADMIN_EMAIL);
    appendAudit(
      req.currentUser!,
      'SEED_DEMO_DATA',
      'SYSTEM',
      `Akun & data simulasi diaktifkan (${added.addedUsers} akun, ${added.addedStudents} mahasantri, ${added.addedRecords} data contoh) tanpa menimpa data nyata & media lembaga.`
    );
    res.json({ ok: true, demoSeeded: true, ...added });
  });

  app.post('/api/admin/reset-demo', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    // Hanya data demo yang dihapus (dikenali dari data contoh bawaan), jadi aman walau Kunci Proteksi aktif.
    const result = removeDemoData();
    appendAudit(
      req.currentUser!,
      'RESET_DEMO_DATA',
      'SYSTEM',
      `Akun & data demo dihapus: ${result.removedUsers} akun, ${result.removedStudents} mahasantri, ${result.removedRecords} data terkait. Data nyata tetap utuh.`
    );
    res.json({ ok: true, demoSeeded: false, ...result, removedUserIds: undefined });
  });

  // Audit log entry for sensitive report exports
  app.post('/api/audit/export', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH'), (req: AuthenticatedRequest, res) => {
    const reportName = sanitizePlainText(req.body?.reportName || 'Laporan SIMA’HAD', 120);
    const format = sanitizePlainText(req.body?.format || 'PDF', 20);
    appendAudit(req.currentUser!, 'EXPORT_REPORT', 'REPORT', `Mengekspor ${reportName} dalam format ${format}.`);
    res.json({ ok: true });
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  const DEFAULT_ASSETLINKS_JSON = JSON.stringify([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'id.ac.uinkendari.simahad',
        sha256_cert_fingerprints: [
          '26:BB:71:CC:A2:EF:39:E4:E8:4E:CC:7C:25:B5:28:74:8D:01:8B:BA:9F:62:29:5D:8C:CB:AA:30:28:CB:81:E9',
        ],
      },
    },
  ]);

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const configured = process.env.ASSETLINKS_JSON?.trim();
    let payload = DEFAULT_ASSETLINKS_JSON;
    if (configured) {
      try {
        payload = JSON.stringify(JSON.parse(configured));
      } catch {
        payload = DEFAULT_ASSETLINKS_JSON;
      }
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(payload);
  });

  return app;
}

async function startServer() {
  // Start background cloud & branding hydration without blocking port binding
  bootHydrationPromise = runBootHydration();

  const app = createApiApp();
  const httpServer = http.createServer(app);
  activeHttpServer = httpServer;

  // =========================================================================
  // VITE DEV MIDDLEWARE OR PRODUCTION STATIC DIST
  // =========================================================================
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    activeViteServer = vite;
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build belum tersedia. Jalankan npm run build.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SIMA’HAD server aktif pada http://0.0.0.0:${PORT}`);
  });
}

if (process.env.SIMAHAD_NO_LISTEN !== '1') {
  startServer().catch((err) => {
    console.error('Gagal menjalankan server SIMA’HAD:', err);
    process.exit(1);
  });
}
