import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStorageOverview, isEphemeralRuntimeEnv, parseVerifiedTimestamp } from './storageProfile.ts';
import type { LocalStoreDiagnostics } from './store.ts';
import type { CloudSnapshotStatus } from './cloudSnapshot.ts';
import type { NightlyBackupStatus } from './nightlyBackup.ts';

function makeLocal(overrides: Partial<LocalStoreDiagnostics> = {}): LocalStoreDiagnostics {
  return {
    dataDir: '/var/lib/simahad/data',
    storeFilePath: '/var/lib/simahad/data/simahad-store.json',
    storeExists: true,
    storeBytes: 42_500,
    mirrorExists: true,
    mirrorBytes: 42_500,
    dailySnapshotDir: '/var/lib/simahad/data/backups',
    dailySnapshotCount: 5,
    latestDailySnapshot: 'simahad-2026-12-10.json',
    lastSavedAt: '2026-12-10T02:00:00.000Z',
    lastSavedBytes: 42_500,
    lastWriteError: null,
    lastWriteErrorAt: null,
    ...overrides,
  };
}

function makeCloud(overrides: Partial<CloudSnapshotStatus> = {}): CloudSnapshotStatus {
  return {
    mode: 'LOCAL_ONLY',
    credentialSource: null,
    restoredFromCloud: false,
    restoredSavedAt: null,
    lastSavedAt: null,
    lastSavedBytes: null,
    pendingSave: false,
    lastError: null,
    lastErrorAt: null,
    reason: 'Dinonaktifkan lewat CLOUD_SNAPSHOT_DISABLED=1.',
    conflictDetectedAt: null,
    quotaPausedUntil: null,
    usage: { since: '2026-12-10T00:00:00.000Z', readUnits: 0, writeUnits: 0, resetsAt: '2026-12-11T08:05:00.000Z' },
    ...overrides,
  };
}

function makeNightly(overrides: Partial<NightlyBackupStatus> = {}): NightlyBackupStatus {
  return {
    configured: true,
    hourWita: 1,
    keep: 30,
    targets: { copyDir: '/var/lib/simahad/backups', drive: null },
    configProblems: [],
    running: false,
    lastRunAt: '2026-12-10T17:00:00.000Z',
    lastSuccessAt: '2026-12-10T17:00:00.000Z',
    lastFileName: 'SIMAHAD_Nightly_2026-12-10_0100WITA.json.gz',
    lastBytes: 12_345,
    lastResults: [{ target: 'COPY_DIR', ok: true, message: 'Tersimpan di /var/lib/simahad/backups.' }],
    nextRunAt: '2026-12-11T17:00:00.000Z',
    ...overrides,
  };
}

test('file existence & writability alone NEVER mark storage as verified persistent', () => {
  const overview = buildStorageOverview({
    env: {},
    local: makeLocal(),
    cloud: makeCloud(),
    nightly: makeNightly(),
    loadedFromDiskOnBoot: true,
    pendingLocalWrite: false,
    auditLogs: [],
    counts: { users: 12, students: 120, attendances: 450 },
    copyDirArchiveCount: 4,
  });

  assert.equal(overview.overallMode, 'EPHEMERAL_AT_RISK');
  assert.equal(overview.ephemeralWarning, true);
  assert.equal(overview.campusStorage.statusLevel, 'EPHEMERAL_WARNING');
  assert.equal(overview.campusStorage.infrastructureDeclaration, 'UNDECLARED_LOCAL');
  assert.equal(overview.campusStorage.writeHealth, 'OK');
  assert.equal(overview.campusStorage.recreateVerification, 'NOT_APPLICABLE');
});

test('Google AI Studio / Cloud Run ephemeral environment preserves data-loss warning when Cloud Firestore is off', () => {
  const env = { K_SERVICE: 'ais-dev-simahad', APP_URL: 'https://ais-dev-demo.asia-northeast1.run.app' };
  assert.equal(isEphemeralRuntimeEnv(env), true);

  const overview = buildStorageOverview({
    env,
    local: makeLocal(),
    cloud: makeCloud(),
    nightly: makeNightly({ configured: false, targets: { copyDir: null, drive: null }, lastResults: [] }),
    loadedFromDiskOnBoot: false,
    pendingLocalWrite: false,
    auditLogs: [],
    counts: { users: 1, students: 0, attendances: 0 },
    copyDirArchiveCount: null,
  });

  assert.equal(overview.overallMode, 'EPHEMERAL_AT_RISK');
  assert.equal(overview.ephemeralWarning, true);
  assert.equal(overview.campusStorage.infrastructureDeclaration, 'EPHEMERAL_ENV');
});

test('campus persistent declaration without recreate verification reports DECLARED_UNVERIFIED (not VERIFIED)', () => {
  const overview = buildStorageOverview({
    env: { SIMAHAD_STORAGE_MODE: 'CAMPUS_PERSISTENT', CLOUD_SNAPSHOT_DISABLED: '1' },
    local: makeLocal(),
    cloud: makeCloud(),
    nightly: makeNightly(),
    loadedFromDiskOnBoot: true,
    pendingLocalWrite: false,
    auditLogs: [],
    counts: { users: 10, students: 80, attendances: 300 },
    copyDirArchiveCount: 7,
  });

  assert.equal(overview.overallMode, 'CAMPUS_UNVERIFIED');
  assert.equal(overview.ephemeralWarning, false);
  assert.equal(overview.campusStorage.statusLevel, 'DECLARED_UNVERIFIED');
  assert.equal(overview.campusStorage.infrastructureDeclaration, 'DECLARED_PERSISTENT');
  assert.equal(overview.campusStorage.writeHealth, 'OK');
  assert.equal(overview.campusStorage.recreateVerification, 'UNVERIFIED');
  assert.equal(overview.serverNasBackup.targetType, 'LOCAL_VOLUME');
  assert.equal(overview.serverNasBackup.archiveCount, 7);
  assert.equal(overview.googleDriveBackup.configured, false);
});

test('campus persistent storage becomes VERIFIED_PERSISTENT only when declared + healthy write + loaded on boot + verified timestamp', () => {
  const verifiedAt = '2026-12-10T10:30:00+08:00';
  assert.ok(parseVerifiedTimestamp(verifiedAt));

  const overview = buildStorageOverview({
    env: {
      SIMAHAD_STORAGE_MODE: 'CAMPUS_PERSISTENT',
      SIMAHAD_PERSISTENCE_VERIFIED_AT: verifiedAt,
      SIMAHAD_BACKUP_TARGET_TYPE: 'SEPARATE_DISK_OR_NAS',
    },
    local: makeLocal(),
    cloud: makeCloud(),
    nightly: makeNightly(),
    loadedFromDiskOnBoot: true,
    pendingLocalWrite: false,
    auditLogs: [
      {
        id: 'aud_1',
        userId: 'usr_super_admin',
        userName: 'Super Admin',
        role: 'SUPER_ADMIN',
        action: 'EXPORT_BACKUP',
        entity: 'SYSTEM',
        summary: 'Unduh backup',
        success: true,
        createdAt: '2026-12-10T03:00:00.000Z',
      },
      {
        id: 'aud_2',
        userId: 'usr_super_admin',
        userName: 'Super Admin',
        role: 'SUPER_ADMIN',
        action: 'RESTORE_BACKUP',
        entity: 'SYSTEM',
        summary: 'Restore backup',
        success: true,
        createdAt: '2026-12-09T04:00:00.000Z',
      },
    ],
    counts: { users: 15, students: 200, attendances: 1200 },
    copyDirArchiveCount: 12,
  });

  assert.equal(overview.overallMode, 'CAMPUS_VERIFIED');
  assert.equal(overview.campusStorage.statusLevel, 'VERIFIED_PERSISTENT');
  assert.equal(overview.campusStorage.recreateVerification, 'VERIFIED');
  assert.equal(overview.serverNasBackup.targetType, 'SEPARATE_DISK_OR_NAS');
  assert.equal(overview.manualBackup.lastExportAt, '2026-12-10T03:00:00.000Z');
  assert.equal(overview.manualBackup.lastRestoreAt, '2026-12-09T04:00:00.000Z');
});

test('local disk write error downgrades campus storage immediately to WRITE_ERROR', () => {
  const overview = buildStorageOverview({
    env: {
      SIMAHAD_STORAGE_MODE: 'CAMPUS_PERSISTENT',
      SIMAHAD_PERSISTENCE_VERIFIED_AT: '2026-12-10T10:30:00+08:00',
    },
    local: makeLocal({
      lastWriteError: 'EACCES: permission denied',
      lastWriteErrorAt: '2026-12-10T05:00:00.000Z',
    }),
    cloud: makeCloud(),
    nightly: makeNightly(),
    loadedFromDiskOnBoot: true,
    pendingLocalWrite: true,
    auditLogs: [],
    counts: { users: 5, students: 20, attendances: 50 },
    copyDirArchiveCount: 2,
  });

  assert.equal(overview.overallMode, 'WRITE_ERROR');
  assert.equal(overview.campusStorage.statusLevel, 'WRITE_ERROR');
  assert.equal(overview.campusStorage.writeHealth, 'ERROR');
  assert.equal(overview.campusStorage.recreateVerification, 'UNVERIFIED');
  assert.equal(overview.campusStorage.lastWriteError, 'EACCES: permission denied');
});
