import fs from 'node:fs';
import path from 'node:path';
import type { AuditLog } from '../src/types/simahad.ts';
import type { NightlyBackupStatus, NightlyTargetResult } from './nightlyBackup.ts';
import type { CloudSnapshotStatus } from './cloudSnapshot.ts';
import type { LocalStoreDiagnostics } from './store.ts';

export type InfrastructureDeclaration = 'DECLARED_PERSISTENT' | 'EPHEMERAL_ENV' | 'UNDECLARED_LOCAL';
export type LocalWriteHealth = 'OK' | 'NOT_WRITTEN_YET' | 'ERROR';
export type RecreateVerificationState = 'VERIFIED' | 'UNVERIFIED' | 'NOT_APPLICABLE';
export type CampusStorageStatusLevel =
  | 'VERIFIED_PERSISTENT'
  | 'DECLARED_UNVERIFIED'
  | 'EPHEMERAL_WARNING'
  | 'WRITE_ERROR';

export type OverallStorageMode =
  | 'CAMPUS_VERIFIED'
  | 'CAMPUS_UNVERIFIED'
  | 'CLOUD_ONLY'
  | 'CLOUD_UNAVAILABLE'
  | 'WRITE_ERROR'
  | 'EPHEMERAL_AT_RISK';

export type BackupTargetType = 'SEPARATE_DISK_OR_NAS' | 'LOCAL_VOLUME' | 'UNCONFIGURED';

export interface CampusStorageStatus {
  statusLevel: CampusStorageStatusLevel;
  infrastructureDeclaration: InfrastructureDeclaration;
  declarationSource: string;
  writeHealth: LocalWriteHealth;
  recreateVerification: RecreateVerificationState;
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

export interface ServerNasBackupStatus {
  configured: boolean;
  copyDir: string | null;
  targetType: BackupTargetType;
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

export interface GoogleDriveServerBackupStatus {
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

export interface ManualBackupStatus {
  available: boolean;
  lastExportAt: string | null;
  lastExportBy: string | null;
  lastRestoreAt: string | null;
  lastRestoreBy: string | null;
  currentUsers: number;
  currentStudents: number;
  currentAttendances: number;
}

export interface StorageOverviewPayload {
  overallMode: OverallStorageMode;
  ephemeralWarning: boolean;
  campusStorage: CampusStorageStatus;
  serverNasBackup: ServerNasBackupStatus;
  googleDriveBackup: GoogleDriveServerBackupStatus;
  manualBackup: ManualBackupStatus;
}

/** Deteksi apakah aplikasi berjalan di lingkungan ephemeral (Google AI Studio / Cloud Run). */
export function isEphemeralRuntimeEnv(env: NodeJS.ProcessEnv): boolean {
  if (env.K_SERVICE || env.K_REVISION || env.CLOUD_RUN_JOB) return true;
  if (env.APP_URL && /\.run\.app(?:\/|$)/i.test(env.APP_URL)) return true;
  return false;
}

/** Validasi timestamp verifikasi uji recreate container dari administrator infrastruktur. */
export function parseVerifiedTimestamp(raw: string | undefined): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toISOString();
}

export function resolveInfrastructureDeclaration(env: NodeJS.ProcessEnv): {
  declaration: InfrastructureDeclaration;
  source: string;
} {
  const rawMode = (env.SIMAHAD_STORAGE_MODE || '').trim().toUpperCase();
  const explicitPersistent = env.SIMAHAD_PERSISTENT_STORAGE === '1' || rawMode === 'CAMPUS_PERSISTENT';
  const explicitEphemeral = env.SIMAHAD_PERSISTENT_STORAGE === '0' || rawMode === 'EPHEMERAL';

  if (explicitEphemeral) {
    return { declaration: 'EPHEMERAL_ENV', source: 'SIMAHAD_STORAGE_MODE=EPHEMERAL' };
  }
  if (explicitPersistent) {
    return {
      declaration: 'DECLARED_PERSISTENT',
      source: rawMode === 'CAMPUS_PERSISTENT' ? 'SIMAHAD_STORAGE_MODE=CAMPUS_PERSISTENT' : 'SIMAHAD_PERSISTENT_STORAGE=1',
    };
  }
  if (isEphemeralRuntimeEnv(env)) {
    return { declaration: 'EPHEMERAL_ENV', source: 'Terdeteksi runtime container ephemeral (Cloud Run / AI Studio)' };
  }
  return {
    declaration: 'UNDECLARED_LOCAL',
    source: 'Belum ada deklarasi SIMAHAD_STORAGE_MODE=CAMPUS_PERSISTENT dari administrator server',
  };
}

export function countNightlyCopyArchives(copyDir: string | null): number | null {
  if (!copyDir) return null;
  try {
    if (!fs.existsSync(copyDir)) return 0;
    return fs
      .readdirSync(copyDir)
      .filter((name) => name.startsWith('SIMAHAD_Nightly_') && name.endsWith('.json.gz')).length;
  } catch {
    return null;
  }
}

export function buildStorageOverview(params: {
  env?: NodeJS.ProcessEnv;
  local: LocalStoreDiagnostics;
  cloud: CloudSnapshotStatus;
  nightly: NightlyBackupStatus;
  loadedFromDiskOnBoot: boolean;
  pendingLocalWrite: boolean;
  auditLogs: AuditLog[];
  counts: { users: number; students: number; attendances: number };
  copyDirArchiveCount?: number | null;
}): StorageOverviewPayload {
  const env = params.env ?? process.env;
  const { declaration, source } = resolveInfrastructureDeclaration(env);

  const writeHealth: LocalWriteHealth = params.local.lastWriteError
    ? 'ERROR'
    : params.local.storeExists && (params.local.storeBytes ?? 0) > 0
      ? 'OK'
      : 'NOT_WRITTEN_YET';

  const verifiedAt = parseVerifiedTimestamp(env.SIMAHAD_PERSISTENCE_VERIFIED_AT);
  let recreateVerification: RecreateVerificationState = 'NOT_APPLICABLE';
  if (declaration === 'DECLARED_PERSISTENT') {
    recreateVerification =
      verifiedAt && params.loadedFromDiskOnBoot && writeHealth === 'OK' ? 'VERIFIED' : 'UNVERIFIED';
  }

  let statusLevel: CampusStorageStatusLevel;
  if (writeHealth === 'ERROR') {
    statusLevel = 'WRITE_ERROR';
  } else if (declaration !== 'DECLARED_PERSISTENT') {
    statusLevel = 'EPHEMERAL_WARNING';
  } else if (recreateVerification === 'VERIFIED') {
    statusLevel = 'VERIFIED_PERSISTENT';
  } else {
    statusLevel = 'DECLARED_UNVERIFIED';
  }

  const campusStorage: CampusStorageStatus = {
    statusLevel,
    infrastructureDeclaration: declaration,
    declarationSource: source,
    writeHealth,
    recreateVerification,
    recreateVerifiedAt: verifiedAt,
    loadedFromDiskOnBoot: params.loadedFromDiskOnBoot,
    dataDir: params.local.dataDir,
    storeFilePath: params.local.storeFilePath,
    storeExists: params.local.storeExists,
    storeBytes: params.local.storeBytes,
    mirrorExists: params.local.mirrorExists,
    mirrorBytes: params.local.mirrorBytes,
    dailySnapshotDir: params.local.dailySnapshotDir,
    dailySnapshotCount: params.local.dailySnapshotCount,
    latestDailySnapshot: params.local.latestDailySnapshot,
    lastSavedAt: params.local.lastSavedAt,
    lastSavedBytes: params.local.lastSavedBytes ?? params.local.storeBytes,
    pendingLocalWrite: params.pendingLocalWrite,
    lastWriteError: params.local.lastWriteError,
    lastWriteErrorAt: params.local.lastWriteErrorAt,
  };

  const copyDir = params.nightly.targets.copyDir;
  const rawBackupTarget = (env.SIMAHAD_BACKUP_TARGET_TYPE || '').trim().toUpperCase();
  const targetType: BackupTargetType = !copyDir
    ? 'UNCONFIGURED'
    : rawBackupTarget === 'SEPARATE_DISK_OR_NAS' || rawBackupTarget === 'NAS' || rawBackupTarget === 'EXTERNAL_DISK'
      ? 'SEPARATE_DISK_OR_NAS'
      : 'LOCAL_VOLUME';

  const sameDirAsData = Boolean(
    copyDir && path.resolve(copyDir) === path.resolve(params.local.dataDir)
  );
  const copyResult = params.nightly.lastResults.find((r) => r.target === 'COPY_DIR') ?? null;
  const driveResult = params.nightly.lastResults.find((r) => r.target === 'GOOGLE_DRIVE') ?? null;

  const serverNasBackup: ServerNasBackupStatus = {
    configured: Boolean(copyDir),
    copyDir,
    targetType,
    sameDirAsData,
    archiveCount:
      params.copyDirArchiveCount !== undefined ? params.copyDirArchiveCount : countNightlyCopyArchives(copyDir),
    keep: params.nightly.keep,
    hourWita: params.nightly.hourWita,
    running: params.nightly.running,
    lastRunAt: params.nightly.lastRunAt,
    lastSuccessAt: copyResult?.ok ? params.nightly.lastRunAt : params.nightly.lastSuccessAt,
    lastFileName: params.nightly.lastFileName,
    lastBytes: params.nightly.lastBytes,
    nextRunAt: copyDir ? params.nightly.nextRunAt : null,
    lastResult: copyResult,
  };

  const googleDriveBackup: GoogleDriveServerBackupStatus = {
    configured: Boolean(params.nightly.targets.drive),
    authMode: params.nightly.targets.drive,
    hourWita: params.nightly.hourWita,
    keep: params.nightly.keep,
    running: params.nightly.running,
    lastRunAt: params.nightly.lastRunAt,
    lastSuccessAt: driveResult?.ok ? params.nightly.lastRunAt : null,
    lastFileName: driveResult?.ok ? params.nightly.lastFileName : null,
    lastBytes: driveResult?.ok ? params.nightly.lastBytes : null,
    nextRunAt: params.nightly.targets.drive ? params.nightly.nextRunAt : null,
    lastResult: driveResult,
    configProblems: params.nightly.configProblems,
  };

  const lastExport = params.auditLogs.find((l) => l.action === 'EXPORT_BACKUP' && l.success !== false);
  const lastRestore = params.auditLogs.find((l) => l.action === 'RESTORE_BACKUP' && l.success !== false);
  const manualBackup: ManualBackupStatus = {
    available: true,
    lastExportAt: lastExport?.createdAt ?? null,
    lastExportBy: lastExport?.userName ?? null,
    lastRestoreAt: lastRestore?.createdAt ?? null,
    lastRestoreBy: lastRestore?.userName ?? null,
    currentUsers: params.counts.users,
    currentStudents: params.counts.students,
    currentAttendances: params.counts.attendances,
  };

  let overallMode: OverallStorageMode;
  if (params.cloud.mode === 'UNAVAILABLE') {
    overallMode = 'CLOUD_UNAVAILABLE';
  } else if (statusLevel === 'WRITE_ERROR') {
    overallMode = 'WRITE_ERROR';
  } else if (statusLevel === 'VERIFIED_PERSISTENT') {
    overallMode = 'CAMPUS_VERIFIED';
  } else if (statusLevel === 'DECLARED_UNVERIFIED') {
    overallMode = 'CAMPUS_UNVERIFIED';
  } else if (params.cloud.mode === 'CLOUD') {
    overallMode = 'CLOUD_ONLY';
  } else {
    overallMode = 'EPHEMERAL_AT_RISK';
  }

  return {
    overallMode,
    ephemeralWarning: overallMode === 'EPHEMERAL_AT_RISK',
    campusStorage,
    serverNasBackup,
    googleDriveBackup,
    manualBackup,
  };
}
