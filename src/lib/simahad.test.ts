import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateWeightedEvaluation,
  canEditEvaluationRecord,
  canOpenQrSessionForFloor,
  canTransitionEvaluationStatus,
  canUnlockEvaluationRecord,
  canUserAccessStudent,
  formatDateWita,
  getOccupancyStatus,
  reconcileUnmarkedStudentStatus,
  validateIndicatorWeights,
  validateRoomPlacement,
  validateStudentImportRows,
} from './domainLogic';
import {
  DEFAULT_MAHAD_ACTIVITY_CATEGORIES,
  mergeDefaultActivityCategories,
  syncScheduledActivitiesAndSessions,
} from './activitySchedule';
import {
  generateDynamicQrToken,
  QR_ROTATION_TTL_MS,
  validateQrAttendanceScan,
} from './qrTokenEngine';
import {
  buildOfficialDormitories,
  buildOfficialFloors,
  buildOfficialRooms,
  createMudabbirahLantai4User,
  DEFAULT_DORM_PUTRA_IMAGE_URL,
  DEFAULT_DORM_PUTRI_IMAGE_URL,
  normalizeDefaultDormitoryImageUrl,
} from './mahadDormitoryCatalog';
import {
  inferNonAsnIdentityType,
  matchesLoginIdentifier,
  normalizeIdentityCode,
  validatePengurusAccountInput,
} from './staffRoles';
import {
  buildSafeResetDataset,
  deduplicateUsers,
  enforceCoreProtectionInvariants,
  isDataProtectionLocked,
  isProtectedPrimarySuperAdmin,
  PRIMARY_SUPER_ADMIN_ID,
} from './dataProtection';
import { createEmptyDataset } from '../../server/demoSeed';
import {
  buildCandidateAuthEmailsForIdentifier,
  buildSyntheticAuthEmails,
  extractGoogleErrorSummary,
  mapUserPrivateDoc,
  mapUserPublicDoc,
} from '../../server/firestoreCloud';
import { eligiblePermitReviewers } from './letterAdministration';
import {
  buildAccountApprovalWaUrl,
  buildFirestoreActivityPayload,
  buildFirestoreAnnouncementPayload,
  buildFirestoreDormitoryPayload,
  buildFirestoreInstitutionPayload,
  buildFirestoreStudentPayload,
  buildPasswordResetWaUrl,
  buildStudentCardQrPayload,
  extractDistinctEvaluationPeriods,
  filterEvaluationRecords,
  getStudentCrossSemesterHistory,
  isSafeAttachmentPreviewUrl,
  isSafeFacilityImagePreviewUrl,
  MAX_ATTACHMENT_DATA_URL_LENGTH,
  normalizeIndonesianPhoneForWa,
  sanitizeAttachmentFileName,
  validateFacilityEvidenceImage,
  validatePermissionAttachment,
} from './featureHelpers';
import {
  buildDriveBackupFileName,
  buildDriveMultipartBody,
  formatFileSizeShort,
  parseDriveBackupPayload,
  selectDriveRetentionToPrune,
  shouldTriggerAutoDriveBackup,
} from './googleDriveBackup';
import type {
  AttendanceSession,
  Dormitory,
  EvaluationIndicator,
  PermissionRequest,
  Room,
  Student,
  UserAccount,
} from '../types/simahad';

const TEST_SECRET = 'simahad-unit-test-hmac-secret-key';

const sampleStudentFloor1: Student = {
  id: 'stu_001',
  userId: 'usr_stu_001',
  nim: '20250101001',
  fullName: 'Ahmad Fauzan',
  gender: 'PUTRA',
  birthPlaceDate: 'Kendari, 12 Mei 2006',
  facultyId: 'fac_ftik',
  studyProgramId: 'prodi_pai',
  cohort: '2025',
  phone: '081200000001',
  email: 'ahmad.fauzan@simahad.test',
  kipStatus: 'AKTIF_KIP',
  entryYear: '2025',
  coachingPeriod: '2025/2026 Ganjil',
  coachingStatus: 'AKTIF',
  dormitoryId: 'dorm_putra',
  floorId: 'floor_putra_1',
  roomId: 'room_p101',
  mentorId: 'usr_pengasuh_1',
  floorLeaderId: 'usr_mudabbir_1',
  coachingGroupId: 'grp_1',
  address: 'Kendari',
  emergencyContact: '081200009999',
  guardianContact: '081200008888',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const sampleStudentFloor2: Student = {
  ...sampleStudentFloor1,
  id: 'stu_025',
  userId: 'usr_stu_025',
  nim: '20250101025',
  fullName: 'Muhammad Iqbal',
  floorId: 'floor_putra_2',
  roomId: 'room_p201',
  floorLeaderId: 'usr_mudabbir_2',
};

test('WITA date formatting returns DD MMMM YYYY in Bahasa Indonesia', () => {
  assert.equal(formatDateWita('2026-08-17T02:00:00.000Z'), '17 Agustus 2026');
});

test('Room placement enforces capacity limit and gender category matching', () => {
  const dormPutra: Dormitory = {
    id: 'dorm_putra',
    code: 'MP-01',
    name: 'Ma’had Putra',
    category: 'PUTRA',
    status: 'AKTIF',
    addressNote: 'Blok Putra',
    imageUrl: '',
  };
  const dormPutri: Dormitory = {
    id: 'dorm_putri',
    code: 'MI-02',
    name: 'Ma’had Putri',
    category: 'PUTRI',
    status: 'AKTIF',
    addressNote: 'Blok Putri',
    imageUrl: '',
  };
  const fullRoom: Room = {
    id: 'room_p102',
    dormitoryId: 'dorm_putra',
    floorId: 'floor_putra_1',
    roomNumber: '102',
    capacity: 5,
    occupiedCount: 5,
    status: 'AKTIF',
    inventorySummary: '5 Kasur',
  };
  const openPutriRoom: Room = {
    id: 'room_i101',
    dormitoryId: 'dorm_putri',
    floorId: 'floor_putri_1',
    roomNumber: '101',
    capacity: 5,
    occupiedCount: 3,
    status: 'AKTIF',
    inventorySummary: '5 Kasur',
  };
  const openPutraRoom: Room = {
    id: 'room_p103',
    dormitoryId: 'dorm_putra',
    floorId: 'floor_putra_1',
    roomNumber: '103',
    capacity: 5,
    occupiedCount: 4,
    status: 'AKTIF',
    inventorySummary: '5 Kasur',
  };

  assert.equal(validateRoomPlacement(sampleStudentFloor1, fullRoom, dormPutra).valid, false);
  assert.equal(validateRoomPlacement(sampleStudentFloor1, openPutriRoom, dormPutri).valid, false);
  assert.equal(validateRoomPlacement(sampleStudentFloor1, openPutraRoom, dormPutra).valid, true);
  assert.equal(getOccupancyStatus(fullRoom).code, 'PENUH');
  assert.equal(getOccupancyStatus(openPutraRoom).code, 'HAMPIR_PENUH');
});

test('RBAC scope isolation prevents Mudabbir and Mahasantri from accessing out-of-scope students', () => {
  const mudabbirL1: UserAccount = {
    id: 'usr_mudabbir_1',
    uid: 'usr_mudabbir_1',
    email: 'mudabbir1@simahad.test',
    fullName: 'Mudabbir Lantai 1',
    gender: 'PUTRA',
    phone: '0812',
    role: 'MUDABBIR',
    roleLabel: 'Mudabbir',
    status: 'ACTIVE',
    scopeDormitoryId: 'dorm_putra',
    scopeFloorId: 'floor_putra_1',
    createdAt: '',
    updatedAt: '',
  };
  const studentAccount: UserAccount = {
    ...mudabbirL1,
    id: 'usr_stu_001',
    uid: 'usr_stu_001',
    role: 'MAHASANTRI',
    roleLabel: 'Mahasantri',
    studentId: 'stu_001',
  };

  assert.equal(canUserAccessStudent(mudabbirL1, sampleStudentFloor1), true);
  assert.equal(canUserAccessStudent(mudabbirL1, sampleStudentFloor2), false);
  assert.equal(canUserAccessStudent(studentAccount, sampleStudentFloor1), true);
  assert.equal(canUserAccessStudent(studentAccount, sampleStudentFloor2), false);
});

test('Dynamic QR token contains zero PII, expires after 20 min, rejects superseded, cross-floor, and duplicate scans', () => {
  const baseMs = Date.parse('2026-12-02T10:00:00.000Z');
  const sessionClosesMs = baseMs + 60 * 60 * 1000;

  const t1 = generateDynamicQrToken({
    sessionId: 'sess_1',
    activityId: 'act_1',
    scopeFloorId: 'floor_putra_1',
    sessionClosesAtMs: sessionClosesMs,
    nowMs: baseMs,
    secret: TEST_SECRET,
  });

  // Zero PII check: NIM must never appear in token
  assert.equal(t1.token.includes(sampleStudentFloor1.nim), false);
  assert.equal(Date.parse(t1.expiresAt) - baseMs, QR_ROTATION_TTL_MS);

  const session: AttendanceSession = {
    id: 'sess_1',
    activityId: 'act_1',
    activityTitle: 'Tahsin Al-Qur’an',
    scopeDormitoryId: 'dorm_putra',
    scopeFloorId: 'floor_putra_1',
    scopeFloorName: 'Lantai 1 Putra',
    openedBy: 'usr_mudabbir_1',
    openedByName: 'Mudabbir L1',
    openedAt: new Date(baseMs).toISOString(),
    closesAt: new Date(sessionClosesMs).toISOString(),
    status: 'OPEN',
    activeTokenId: t1.tokenId,
    activeToken: t1.token,
    tokenIssuedAt: t1.issuedAt,
    tokenExpiresAt: t1.expiresAt,
    rotationCount: 0,
  };

  // 1. Valid scan on-time -> HADIR
  const validScan = validateQrAttendanceScan({
    rawToken: t1.token,
    student: sampleStudentFloor1,
    session,
    existingAttendances: [],
    activityStartIso: new Date(baseMs).toISOString(),
    lateThresholdMinutes: 15,
    nowMs: baseMs + 5 * 60 * 1000,
    secret: TEST_SECRET,
  });
  assert.equal(validScan.ok, true);
  assert.equal(validScan.status, 'HADIR');

  // 2. Cross-floor scan -> REJECTED (SCOPE_MISMATCH)
  const crossFloor = validateQrAttendanceScan({
    rawToken: t1.token,
    student: sampleStudentFloor2,
    session,
    existingAttendances: [],
    activityStartIso: new Date(baseMs).toISOString(),
    lateThresholdMinutes: 15,
    nowMs: baseMs + 5 * 60 * 1000,
    secret: TEST_SECRET,
  });
  assert.equal(crossFloor.ok, false);
  assert.equal(crossFloor.code, 'SCOPE_MISMATCH');

  // 3. Duplicate attendance -> REJECTED (DUPLICATE_ATTENDANCE)
  const dup = validateQrAttendanceScan({
    rawToken: t1.token,
    student: sampleStudentFloor1,
    session,
    existingAttendances: [
      {
        id: 'att_1',
        sessionId: 'sess_1',
        activityId: 'act_1',
        studentId: 'stu_001',
        userId: 'usr_stu_001',
        studentName: 'Ahmad Fauzan',
        nim: '20250101001',
        floorId: 'floor_putra_1',
        status: 'HADIR',
        method: 'QR_DINAMIS',
        recordedAt: new Date(baseMs + 5 * 60 * 1000).toISOString(),
        recordedBy: 'usr_stu_001',
      },
    ],
    activityStartIso: new Date(baseMs).toISOString(),
    lateThresholdMinutes: 15,
    nowMs: baseMs + 6 * 60 * 1000,
    secret: TEST_SECRET,
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.code, 'DUPLICATE_ATTENDANCE');

  // 4. Expired token (>20 min) -> REJECTED (TOKEN_EXPIRED)
  const expired = validateQrAttendanceScan({
    rawToken: t1.token,
    student: sampleStudentFloor1,
    session,
    existingAttendances: [],
    activityStartIso: new Date(baseMs).toISOString(),
    lateThresholdMinutes: 15,
    nowMs: baseMs + QR_ROTATION_TTL_MS + 1000,
    secret: TEST_SECRET,
  });
  assert.equal(expired.ok, false);
  assert.equal(expired.code, 'TOKEN_EXPIRED');

  // 5. Rotated / superseded token -> REJECTED (TOKEN_SUPERSEDED)
  const t2 = generateDynamicQrToken({
    sessionId: 'sess_1',
    activityId: 'act_1',
    scopeFloorId: 'floor_putra_1',
    sessionClosesAtMs: sessionClosesMs,
    nowMs: baseMs + 10 * 60 * 1000,
    secret: TEST_SECRET,
  });
  const rotatedSession: AttendanceSession = {
    ...session,
    activeTokenId: t2.tokenId,
    activeToken: t2.token,
  };
  const oldTokenScan = validateQrAttendanceScan({
    rawToken: t1.token,
    student: sampleStudentFloor1,
    session: rotatedSession,
    existingAttendances: [],
    activityStartIso: new Date(baseMs).toISOString(),
    lateThresholdMinutes: 15,
    nowMs: baseMs + 11 * 60 * 1000,
    secret: TEST_SECRET,
  });
  assert.equal(oldTokenScan.ok, false);
  assert.equal(oldTokenScan.code, 'TOKEN_SUPERSEDED');
});

test('Evaluation weights enforce 100%, distinguish null from 0, and lock finalized records', () => {
  const indicators: EvaluationIndicator[] = [
    { id: 'ind_1', name: 'Kehadiran', weight: 40, description: '', active: true },
    { id: 'ind_2', name: 'Kedisiplinan', weight: 30, description: '', active: true },
    { id: 'ind_3', name: 'Tahsin', weight: 30, description: '', active: true },
  ];
  assert.equal(validateIndicatorWeights(indicators).valid, true);
  assert.equal(validateIndicatorWeights(indicators.slice(0, 2)).valid, false);

  const unassessed = calculateWeightedEvaluation(indicators, { ind_1: null, ind_2: null, ind_3: null });
  assert.equal(unassessed.finalScore, null);
  assert.equal(unassessed.predicate, 'Belum Dinilai');

  const zeroScore = calculateWeightedEvaluation(indicators, { ind_1: 0, ind_2: 0, ind_3: 0 });
  assert.equal(zeroScore.finalScore, 0);

  assert.equal(canEditEvaluationRecord('PENGASUH', 'DRAFT'), true);
  assert.equal(canEditEvaluationRecord('PENGASUH', 'FINAL'), false);
  assert.equal(canEditEvaluationRecord('PIMPINAN', 'DRAFT'), true);
  assert.equal(canEditEvaluationRecord('SUPER_ADMIN', 'DRAFT'), false);
  assert.equal(canEditEvaluationRecord('SUPER_ADMIN', 'FINAL'), false);
  assert.equal(canUnlockEvaluationRecord('SUPER_ADMIN', 'FINAL'), true);
  assert.equal(canUnlockEvaluationRecord('ADMIN_OPERATOR', 'TERVERIFIKASI'), true);
  assert.equal(canUnlockEvaluationRecord('ADMIN_OPERATOR', 'DRAFT'), false);
  assert.equal(canUnlockEvaluationRecord('PIMPINAN', 'FINAL'), false);
  assert.equal(canTransitionEvaluationStatus({ role: 'PENGASUH', staffCategory: 'PENGASUH' }, 'DRAFT', 'TERVERIFIKASI'), true);
  assert.equal(canTransitionEvaluationStatus({ role: 'PENGASUH', staffCategory: 'MUSYRIF' }, 'DRAFT', 'TERVERIFIKASI'), false);
  assert.equal(canTransitionEvaluationStatus({ role: 'PIMPINAN', staffCategory: 'SEKRETARIS' }, 'TERVERIFIKASI', 'FINAL'), true);
  assert.equal(canTransitionEvaluationStatus({ role: 'SUPER_ADMIN' }, 'FINAL', 'DRAFT'), true);
});

test('Session reconciliation grants IZIN only for approved permissions and ALPA for unapproved', () => {
  const pendingPerm: PermissionRequest = {
    id: 'perm_1',
    code: 'IZN-001',
    studentId: 'stu_001',
    userId: 'usr_stu_001',
    studentName: 'Ahmad Fauzan',
    nim: '20250101001',
    dormitoryId: 'dorm_putra',
    floorId: 'floor_putra_1',
    type: 'Izin Keluar Asrama',
    reason: 'Keperluan akademik',
    destination: 'Perpustakaan',
    contactDuringLeave: '0812',
    startTime: '2026-12-02T08:00:00.000Z',
    endTime: '2026-12-02T18:00:00.000Z',
    affectedActivityIds: ['act_1'],
    status: 'MENUNGGU_PERSETUJUAN',
    requiresLeaderApproval: false,
    history: [],
    createdAt: '',
    updatedAt: '',
  };

  // Presensi kegiatan 10:00-11:00 UTC berada sepenuhnya di dalam masa izin 08:00-18:00 UTC
  const presence = { startMs: Date.parse('2026-12-02T10:00:00.000Z'), endMs: Date.parse('2026-12-02T11:00:00.000Z') };
  const unapprovedResult = reconcileUnmarkedStudentStatus('stu_001', 'act_1', presence, [], [pendingPerm]);
  assert.equal(unapprovedResult.reconciledStatus, 'ALPA');

  const approvedResult = reconcileUnmarkedStudentStatus(
    'stu_001',
    'act_1',
    presence,
    [],
    [{ ...pendingPerm, status: 'DISETUJUI' }]
  );
  assert.equal(approvedResult.reconciledStatus, 'IZIN');
});

test('Bulk import validation catches duplicate NIMs and invalid gender values', () => {
  const existing = new Set(['20250101001']);
  const result = validateStudentImportRows(
    [
      { nim: '20250101001', fullName: 'Duplikat DB', gender: 'PUTRA', facultyCode: 'FTIK', studyProgramName: 'PAI', cohort: '2025' },
      { nim: '20250101999', fullName: 'Valid Baru', gender: 'PUTRI', facultyCode: 'FEBI', studyProgramName: 'PBS', cohort: '2025' },
      { nim: '20250101999', fullName: 'Duplikat Batch', gender: 'PUTRI', facultyCode: 'FEBI', studyProgramName: 'PBS', cohort: '2025' },
      { nim: '20250101998', fullName: 'Salah Gender', gender: 'UNKNOWN', facultyCode: 'FUAD', studyProgramName: 'IAT', cohort: '2025' },
    ],
    existing
  );

  assert.equal(result.validRows.length, 1);
  assert.equal(result.errors.length, 3);
});

test('QR Presensi RBAC restricts Pimpinan/Admin, locks Mudabbir to own floor, and grants Pengasuh/Musyrif global scope', () => {
  const baseUser: UserAccount = {
    id: 'usr_test',
    uid: 'usr_test',
    email: 'test@simahad.test',
    fullName: 'Penguji',
    gender: 'PUTRA',
    phone: '0812',
    role: 'MUDABBIR',
    roleLabel: 'Mudabbir',
    status: 'ACTIVE',
    scopeDormitoryId: 'dorm_putra',
    scopeFloorId: 'floor_putra_1',
    createdAt: '',
    updatedAt: '',
  };

  // Mudabbir: ONLY own floor, NEVER other floor or ALL
  assert.equal(canOpenQrSessionForFloor(baseUser, 'floor_putra_1', 'dorm_putra'), true);
  assert.equal(canOpenQrSessionForFloor(baseUser, 'floor_putra_2', 'dorm_putra'), false);
  assert.equal(canOpenQrSessionForFloor(baseUser, 'ALL', 'ALL'), false);

  // Pengasuh / Musyrif / Musyrifah: ALL mahasantri and any floor
  const pengasuh: UserAccount = { ...baseUser, role: 'PENGASUH', roleLabel: 'Musyrif' };
  assert.equal(canOpenQrSessionForFloor(pengasuh, 'ALL', 'ALL'), true);
  assert.equal(canOpenQrSessionForFloor(pengasuh, 'floor_putri_2', 'dorm_putri'), true);

  // Pimpinan, Super Admin, Mahasantri: NOT permitted to open QR sessions
  assert.equal(canOpenQrSessionForFloor({ ...baseUser, role: 'PIMPINAN' }, 'ALL', 'ALL'), false);
  assert.equal(canOpenQrSessionForFloor({ ...baseUser, role: 'SUPER_ADMIN' }, 'floor_putra_1', 'dorm_putra'), false);
  assert.equal(canOpenQrSessionForFloor({ ...baseUser, role: 'MAHASANTRI' }, 'floor_putra_1', 'dorm_putra'), false);

  // Validate Pengasuh global QR token accepts Mahasantri from ANY floor/dormitory
  const baseMs = Date.parse('2026-12-03T10:00:00.000Z');
  const closesMs = baseMs + 60 * 60 * 1000;
  const globalToken = generateDynamicQrToken({
    sessionId: 'sess_global',
    activityId: 'act_global',
    scopeFloorId: 'ALL',
    sessionClosesAtMs: closesMs,
    nowMs: baseMs,
    secret: TEST_SECRET,
  });
  const globalSession: AttendanceSession = {
    id: 'sess_global',
    activityId: 'act_global',
    activityTitle: 'Kajian Umum Ma’had',
    scopeDormitoryId: 'ALL',
    scopeFloorId: 'ALL',
    scopeFloorName: 'Seluruh Mahasantri (Ma’had Putra & Ma’had Putri)',
    openedBy: 'usr_pengasuh_1',
    openedByName: 'Ust. Abdul Karim',
    openedAt: new Date(baseMs).toISOString(),
    closesAt: new Date(closesMs).toISOString(),
    status: 'OPEN',
    activeTokenId: globalToken.tokenId,
    activeToken: globalToken.token,
    tokenIssuedAt: globalToken.issuedAt,
    tokenExpiresAt: globalToken.expiresAt,
    rotationCount: 0,
  };

  const scanFloor1 = validateQrAttendanceScan({
    rawToken: globalToken.token,
    student: sampleStudentFloor1,
    session: globalSession,
    existingAttendances: [],
    activityStartIso: new Date(baseMs).toISOString(),
    lateThresholdMinutes: 15,
    nowMs: baseMs + 3 * 60 * 1000,
    secret: TEST_SECRET,
  });
  const scanFloor2 = validateQrAttendanceScan({
    rawToken: globalToken.token,
    student: sampleStudentFloor2,
    session: globalSession,
    existingAttendances: [],
    activityStartIso: new Date(baseMs).toISOString(),
    lateThresholdMinutes: 15,
    nowMs: baseMs + 4 * 60 * 1000,
    secret: TEST_SECRET,
  });
  assert.equal(scanFloor1.ok, true);
  assert.equal(scanFloor2.ok, true);
});

test('Official Ma’had Putra (3 lantai, 43 kamar) and Ma’had Putri (4 lantai, 45 kamar) catalog matches exact UIN Kendari room lists', () => {
  const dorms = buildOfficialDormitories();
  const floors = buildOfficialFloors();
  const rooms = buildOfficialRooms();

  assert.equal(dorms.length, 2);
  assert.equal(floors.filter((f) => f.dormitoryId === 'dorm_putra').length, 3);
  assert.equal(floors.filter((f) => f.dormitoryId === 'dorm_putri').length, 4);
  assert.equal(rooms.length, 88);

  const byFloor = (floorId: string) => rooms.filter((r) => r.floorId === floorId).map((r) => r.roomNumber);

  // Putra
  assert.deepEqual(byFloor('floor_putra_1'), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13']);
  assert.deepEqual(byFloor('floor_putra_2'), ['14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28']);
  assert.deepEqual(byFloor('floor_putra_3'), ['29', '30', '31', '32', '33', '34', '35', '36', '37', '38', '39', '40', '41', '42', '43']);

  // Putri
  assert.deepEqual(byFloor('floor_putri_1'), ['103', '104', '105', '106', '107', '108', '110', '111', '112', '116', '117', '118']);
  assert.deepEqual(byFloor('floor_putri_2'), ['203', '204', '205', '206', '207', '208', '210', '211', '212', '213']);
  assert.deepEqual(byFloor('floor_putri_3'), ['303', '304', '305', '306', '307', '308', '310', '311', '312', '313', '316', '317', '318']);
  assert.deepEqual(byFloor('floor_putri_4'), ['403', '404', '405', '406', '407', '408', '410', '411', '412', '413']);

  // Mudabbirah Lantai 4 Putri sees only students placed in floor_putri_4 (and not unplaced or other-floor students)
  const mudabbirahL4 = createMudabbirahLantai4User('2026-01-01T00:00:00.000Z');
  const unplacedStudent: Student = { ...sampleStudentFloor1, gender: 'PUTRI', dormitoryId: 'dorm_putri', floorId: '', roomId: '' };
  const placedL4Student: Student = {
    ...sampleStudentFloor1,
    gender: 'PUTRI',
    dormitoryId: 'dorm_putri',
    floorId: 'floor_putri_4',
    roomId: 'room_putri_410',
  };
  assert.equal(canUserAccessStudent(mudabbirahL4, unplacedStudent), false);
  assert.equal(canUserAccessStudent(mudabbirahL4, placedL4Student), true);
  assert.equal(canUserAccessStudent(mudabbirahL4, sampleStudentFloor1), false);
});

test('Pengurus account validation enforces NIP for Mudir/Sekretaris/Pengasuh ASN, alternative ID for Pengasuh Non-ASN, and flexible ID for Musyrif/Musyrifah', () => {
  // 1. Mudir: MUST have valid NIP (ASN)
  const mudirNoNip = validatePengurusAccountInput(
    { staffCategory: 'MUDIR', fullName: 'Dr. H. Mudir', email: 'mudir@uinkendari.ac.id', password: 'Password123!' },
    { requirePassword: true }
  );
  assert.equal(mudirNoNip.valid, false);

  const mudirValid = validatePengurusAccountInput(
    { staffCategory: 'MUDIR', fullName: 'Dr. H. Mudir', nip: '19760512 200501 1 004', password: 'Password123!' },
    { requirePassword: true }
  );
  assert.equal(mudirValid.valid, true);
  assert.equal(mudirValid.resolved?.role, 'PIMPINAN');
  assert.equal(mudirValid.resolved?.employmentStatus, 'ASN');
  assert.equal(mudirValid.resolved?.nip, '197605122005011004');
  assert.equal(mudirValid.resolved?.email, 'nip.197605122005011004@pengurus.simahad.internal');

  // 2. Sekretaris: MUST have valid NIP (ASN)
  const sekNoNip = validatePengurusAccountInput(
    { staffCategory: 'SEKRETARIS', fullName: 'Hj. Sekretaris', password: 'Password123!' },
    { requirePassword: true }
  );
  assert.equal(sekNoNip.valid, false);

  const sekValid = validatePengurusAccountInput(
    { staffCategory: 'SEKRETARIS', fullName: 'Hj. Sekretaris', nip: '197809142006042002', password: 'Password123!' },
    { requirePassword: true }
  );
  assert.equal(sekValid.valid, true);
  assert.equal(sekValid.resolved?.role, 'PIMPINAN');
  assert.equal(sekValid.resolved?.employmentStatus, 'ASN');

  // 3a. Pengasuh ASN: MUST have NIP
  const pengasuhAsnNoNip = validatePengurusAccountInput(
    { staffCategory: 'PENGASUH', employmentStatus: 'ASN', fullName: 'Ust. Pengasuh ASN', identityNumber: '7471054806920001', password: 'Password123!' },
    { requirePassword: true }
  );
  assert.equal(pengasuhAsnNoNip.valid, false);

  const pengasuhAsnValid = validatePengurusAccountInput(
    { staffCategory: 'PENGASUH', employmentStatus: 'ASN', fullName: 'Ust. Pengasuh ASN', nip: '198403102011011008', password: 'Password123!' },
    { requirePassword: true }
  );
  assert.equal(pengasuhAsnValid.valid, true);
  assert.equal(pengasuhAsnValid.resolved?.identityType, 'NIP');

  // 3b. Pengasuh Non-ASN: allows NIK / NIDN / ID Pengurus without NIP
  const pengasuhNonAsnValid = validatePengurusAccountInput(
    {
      staffCategory: 'PENGASUH',
      employmentStatus: 'NON_ASN',
      fullName: 'Ustzh. Pengasuh Non-ASN',
      identityType: 'NIK',
      identityNumber: '7471054806920001',
      password: 'Password123!',
    },
    { requirePassword: true }
  );
  assert.equal(pengasuhNonAsnValid.valid, true);
  assert.equal(pengasuhNonAsnValid.resolved?.employmentStatus, 'NON_ASN');
  assert.equal(pengasuhNonAsnValid.resolved?.identityType, 'NIK');
  assert.equal(pengasuhNonAsnValid.resolved?.identityNumber, '7471054806920001');

  // 4 & 5. Musyrif (Putra) and Musyrifah (Putri)
  const musyrifValid = validatePengurusAccountInput(
    { staffCategory: 'MUSYRIF', employmentStatus: 'NON_ASN', fullName: 'Ust. Musyrif', identityType: 'ID_PENGURUS', identityNumber: 'MSF-202501', password: 'Password123!' },
    { requirePassword: true }
  );
  assert.equal(musyrifValid.valid, true);
  assert.equal(musyrifValid.resolved?.gender, 'PUTRA');
  assert.equal(musyrifValid.resolved?.scopeDormitoryId, 'dorm_putra');

  const musyrifahValid = validatePengurusAccountInput(
    { staffCategory: 'MUSYRIFAH', employmentStatus: 'NON_ASN', fullName: 'Ustzh. Musyrifah', identityType: 'ID_PENGURUS', identityNumber: 'MSFH-202501', password: 'Password123!' },
    { requirePassword: true }
  );
  assert.equal(musyrifahValid.valid, true);
  assert.equal(musyrifahValid.resolved?.gender, 'PUTRI');
  assert.equal(musyrifahValid.resolved?.scopeDormitoryId, 'dorm_putri');

  // Login identifier matching (NIP with spaces, Non-ASN ID with hyphens, Email)
  const mudirUser = {
    email: mudirValid.resolved!.email,
    nip: mudirValid.resolved!.nip,
  };
  assert.equal(matchesLoginIdentifier(mudirUser, '197605122005011004'), true);
  assert.equal(matchesLoginIdentifier(mudirUser, '19760512 200501 1 004'), true);
  assert.equal(matchesLoginIdentifier(mudirUser, '19760512-200501-1-004'), true);
  assert.equal(matchesLoginIdentifier(mudirUser, '999999999999999999'), false);

  const nonAsnUser = {
    email: pengasuhNonAsnValid.resolved!.email,
    identityNumber: pengasuhNonAsnValid.resolved!.identityNumber,
  };
  assert.equal(matchesLoginIdentifier(nonAsnUser, '7471054806920001'), true);
  assert.equal(matchesLoginIdentifier(nonAsnUser, '7471-0548-0692-0001'), true);
  assert.equal(inferNonAsnIdentityType('7471054806920001'), 'NIK');
  assert.equal(inferNonAsnIdentityType('20250101001'), 'NIM');
  assert.equal(inferNonAsnIdentityType('MSF-202501'), 'ID_PENGURUS');
});

test('Data protection lock protects Primary Super Admin, registered Pengurus accounts, and uploaded logos/images', () => {
  const empty = createEmptyDataset();
  assert.equal(isDataProtectionLocked(empty), true);

  // Add a real registered Mudir account + custom institution logo/banner/dorm photo
  const realMudir: UserAccount = {
    id: 'usr_a1b2c3d4e5f6',
    uid: 'usr_a1b2c3d4e5f6',
    email: 'nip.197605122005011004@pengurus.simahad.internal',
    nip: '197605122005011004',
    fullName: 'Dr. H. Mudir Asli',
    gender: 'PUTRA',
    phone: '085241000101',
    role: 'PIMPINAN',
    roleLabel: 'Mudir',
    staffCategory: 'MUDIR',
    employmentStatus: 'ASN',
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: '',
  };
  const liveDataset = {
    ...empty,
    institution: {
      ...empty.institution,
      appName: 'SIMA’HAD Resmi',
      logoDataUrl: 'data:image/png;base64,CUSTOM_LOGO',
      heroBannerDataUrl: 'data:image/jpeg;base64,CUSTOM_BANNER',
    },
    dormitories: empty.dormitories.map((d) =>
      d.id === 'dorm_putra' ? { ...d, imageUrl: 'data:image/jpeg;base64,CUSTOM_DORM_PUTRA' } : d
    ),
    users: [...empty.users, realMudir],
  };

  // Safe reset MUST preserve Primary Super Admin, realMudir, institution settings, logos, and custom dorm image
  const afterReset = buildSafeResetDataset(liveDataset, createEmptyDataset());
  assert.equal(afterReset.users.some((u) => isProtectedPrimarySuperAdmin(u)), true);
  assert.equal(afterReset.users.some((u) => u.id === realMudir.id && u.nip === '197605122005011004'), true);
  assert.equal(afterReset.institution.appName, 'SIMA’HAD Resmi');
  assert.equal(afterReset.institution.logoDataUrl, 'data:image/png;base64,CUSTOM_LOGO');
  assert.equal(afterReset.institution.heroBannerDataUrl, 'data:image/jpeg;base64,CUSTOM_BANNER');
  assert.equal(
    afterReset.dormitories.find((d) => d.id === 'dorm_putra')?.imageUrl,
    'data:image/jpeg;base64,CUSTOM_DORM_PUTRA'
  );

  // Core invariants restore Primary Super Admin role/status/email if tampered
  afterReset.users[0].role = 'MAHASANTRI';
  afterReset.users[0].status = 'INACTIVE';
  enforceCoreProtectionInvariants(afterReset, 'susenlatu971@gmail.com');
  assert.equal(afterReset.users[0].role, 'SUPER_ADMIN');
  assert.equal(afterReset.users[0].status, 'ACTIVE');
  assert.equal(afterReset.users[0].email, 'susenlatu971@gmail.com');
});

test('WhatsApp phone normalization and account/password-reset URLs handle Indonesian formats safely', () => {
  assert.equal(normalizeIndonesianPhoneForWa('0852-4100-0101'), '6285241000101');
  assert.equal(normalizeIndonesianPhoneForWa('+62 812 3456 7890'), '6281234567890');
  assert.equal(normalizeIndonesianPhoneForWa('81345678901'), '6281345678901');
  assert.equal(normalizeIndonesianPhoneForWa('12345'), null);
  assert.equal(normalizeIndonesianPhoneForWa(''), null);

  const approval = buildAccountApprovalWaUrl({
    fullName: 'Ahmad Fauzan',
    phone: '085241000101',
    identifier: '20250101001',
    roleLabel: 'Mahasantri',
    portalUrl: 'https://simahad.test',
  });
  assert.ok(approval.url?.startsWith('https://wa.me/6285241000101?text='));
  assert.ok(approval.message.includes('Ahmad Fauzan'));
  assert.ok(approval.message.includes('20250101001'));

  const reset = buildPasswordResetWaUrl({
    fullName: 'Siti Aisyah',
    phone: '+628123456789',
    ticketCode: 'RST-001',
    identifier: '20250101002',
    temporaryPassword: 'TempPass!2026',
  });
  assert.ok(reset.url?.startsWith('https://wa.me/628123456789?text='));
  assert.ok(reset.message.includes('RST-001'));
  assert.ok(reset.message.includes('TempPass!2026'));

  const noPhone = buildAccountApprovalWaUrl({
    fullName: 'Tanpa WA',
    phone: 'abc',
    identifier: 'user@test',
    roleLabel: 'Pengasuh',
  });
  assert.equal(noPhone.url, null);
});

test('Permission attachment validation allows PNG/JPEG/WEBP/PDF within limit and rejects SVG/HTML/oversized payloads', () => {
  const validPng = validatePermissionAttachment(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',
    '../surat dokter (final).png'
  );
  assert.equal(validPng.ok, true);
  if (validPng.ok) {
    assert.equal(validPng.mimeType, 'image/png');
    assert.equal(validPng.fileName.includes('/'), false);
  }

  const validPdf = validatePermissionAttachment(
    'data:application/pdf;base64,JVBERi0xLjQ=',
    'undangan-kampus.pdf'
  );
  assert.equal(validPdf.ok, true);
  assert.equal(isSafeAttachmentPreviewUrl('data:application/pdf;base64,JVBERi0xLjQ='), true);

  // Reject XSS vectors (SVG, HTML, JavaScript)
  assert.equal(validatePermissionAttachment('data:image/svg+xml;base64,PHN2Zz4=', 'x.svg').ok, false);
  assert.equal(validatePermissionAttachment('data:text/html;base64,PHNjcmlwdD4=', 'x.html').ok, false);
  assert.equal(validatePermissionAttachment('javascript:alert(1)', 'x.js').ok, false);
  assert.equal(isSafeAttachmentPreviewUrl('data:image/svg+xml;base64,PHN2Zz4='), false);

  // Reject oversized data URL
  const huge = `data:image/png;base64,${'A'.repeat(MAX_ATTACHMENT_DATA_URL_LENGTH)}`;
  assert.equal(validatePermissionAttachment(huge, 'big.png').ok, false);
  assert.equal(sanitizeAttachmentFileName('../../evil<script>.png').includes('/'), false);
});

test('Firestore payload mappers conform to blueprint schemas and Student QR payload avoids sensitive PII', () => {
  const empty = createEmptyDataset();
  const instPayload = buildFirestoreInstitutionPayload(empty.institution);
  assert.ok(typeof instPayload.appName === 'string' && instPayload.appName.length <= 60);

  const stuPayload = buildFirestoreStudentPayload(sampleStudentFloor1);
  assert.equal(stuPayload.nim, '20250101001');
  assert.equal(stuPayload.gender, 'PUTRA');

  const dormPayload = buildFirestoreDormitoryPayload(empty.dormitories[0]);
  assert.equal(dormPayload.category, 'PUTRA');

  const actPayload = buildFirestoreActivityPayload({
    id: 'act_1',
    title: 'Kajian Subuh',
    categoryId: 'cat_1',
    description: '',
    date: '2026-12-04',
    startTime: '05:00',
    endTime: '06:00',
    location: 'Masjid Ma’had',
    picName: 'Ust. Pembina',
    targetScope: 'SEMUA',
    mandatory: true,
    recurrence: 'HARIAN',
    attendanceMethod: 'QR_DINAMIS',
    status: 'TERJADWAL',
    createdAt: '',
  });
  assert.equal(actPayload.status, 'TERJADWAL');

  const annPayload = buildFirestoreAnnouncementPayload(
    {
      id: 'ann_1',
      title: 'Pengumuman Resmi',
      content: 'Jadwal pembinaan pekan ini.',
      category: 'UMUM',
      targetAudience: 'PUBLIK',
      isPublic: true,
      createdBy: 'usr_1',
      createdByName: 'Admin',
      createdAt: '',
    },
    'uid_super_admin'
  );
  assert.equal(annPayload.createdBy, 'uid_super_admin');

  const cardQr = buildStudentCardQrPayload(sampleStudentFloor1);
  assert.equal(cardQr, 'SIMAHAD-CARD|v1|20250101001|stu_001|PUTRA');
  assert.equal(cardQr.includes(sampleStudentFloor1.phone), false);
  assert.equal(cardQr.includes(sampleStudentFloor1.email), false);
});

test('Cross-semester evaluation archive helpers extract periods, filter records, and sort student history', () => {
  const records = [
    {
      id: 'ev_1',
      studentId: 'stu_001',
      studentName: 'Ahmad Fauzan',
      nim: '20250101001',
      dormitoryName: 'Ma’had Putra',
      periodName: '2025/2026 Ganjil',
      status: 'ARSIP' as const,
      updatedAt: '2026-01-15T10:00:00.000Z',
    },
    {
      id: 'ev_2',
      studentId: 'stu_001',
      studentName: 'Ahmad Fauzan',
      nim: '20250101001',
      dormitoryName: 'Ma’had Putra',
      periodName: '2025/2026 Genap',
      status: 'DIPUBLIKASIKAN' as const,
      updatedAt: '2026-06-20T10:00:00.000Z',
    },
    {
      id: 'ev_3',
      studentId: 'stu_002',
      studentName: 'Siti Aisyah',
      nim: '20250101002',
      dormitoryName: 'Ma’had Putri',
      periodName: '2025/2026 Genap',
      status: 'DRAFT' as const,
      updatedAt: '2026-06-18T10:00:00.000Z',
    },
  ];

  const periods = extractDistinctEvaluationPeriods(records, '2026/2027 Ganjil');
  assert.deepEqual(periods, ['2026/2027 Ganjil', '2025/2026 Ganjil', '2025/2026 Genap']);

  const filtered = filterEvaluationRecords(records, {
    period: '2025/2026 Genap',
    status: 'DIPUBLIKASIKAN',
    query: 'ahmad',
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'ev_2');

  const history = getStudentCrossSemesterHistory(records, 'stu_001');
  assert.equal(history.length, 2);
  assert.equal(history[0].id, 'ev_2');
  assert.equal(history[1].id, 'ev_1');
});

test('Facility damage evidence image validation allows PNG/JPG/WEBP and rejects PDF/SVG/HTML/oversized', () => {
  const validJpg = validateFacilityEvidenceImage(
    'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/',
    'kipas-rusak.jpg'
  );
  assert.equal(validJpg.ok, true);
  if (validJpg.ok) {
    assert.equal(validJpg.mimeType, 'image/jpeg');
    assert.equal(validJpg.fileName, 'kipas-rusak.jpg');
  }
  assert.equal(isSafeFacilityImagePreviewUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);

  // Reject non-image formats (PDF, SVG, HTML)
  assert.equal(validateFacilityEvidenceImage('data:application/pdf;base64,JVBERi0xLjQ=', 'doc.pdf').ok, false);
  assert.equal(validateFacilityEvidenceImage('data:image/svg+xml;base64,PHN2Zz4=', 'x.svg').ok, false);
  assert.equal(validateFacilityEvidenceImage('data:text/html;base64,PHNjcmlwdD4=', 'x.html').ok, false);
  assert.equal(isSafeFacilityImagePreviewUrl('data:application/pdf;base64,JVBERi0xLjQ='), false);

  // Reject oversized image
  const huge = `data:image/jpeg;base64,${'A'.repeat(MAX_ATTACHMENT_DATA_URL_LENGTH)}`;
  assert.equal(validateFacilityEvidenceImage(huge, 'oversize.jpg').ok, false);
});

test('Manual login identifier matches Email, NIM, NIP, and NIK with whitespace/hyphen normalization', () => {
  const sampleAccount = {
    email: 'mahasantri.test@uinkendari.ac.id',
    nim: '20250101001',
    nip: '19800101 200501 1 001',
    identityNumber: '7471-0101-0190-0001',
  };

  assert.equal(matchesLoginIdentifier(sampleAccount, 'MAHASANTRI.TEST@UINKENDARI.AC.ID'), true);
  assert.equal(matchesLoginIdentifier(sampleAccount, '2025 0101 001'), true);
  assert.equal(matchesLoginIdentifier(sampleAccount, '2025-0101-001'), true);
  assert.equal(matchesLoginIdentifier(sampleAccount, '198001012005011001'), true);
  assert.equal(matchesLoginIdentifier(sampleAccount, '7471010101900001'), true);
  assert.equal(matchesLoginIdentifier(sampleAccount, '99999999'), false);
});

test('Cloud persistence synthetic auth aliases and public/private user document PII isolation', () => {
  const emails = buildSyntheticAuthEmails({
    email: 'Pengurus.Test@uinkendari.ac.id',
    nip: '19800101 200501 1 001',
    nim: '2025-0101-001',
    identityNumber: '7471-0101-0190-0001',
  });
  assert.ok(emails.includes('pengurus.test@uinkendari.ac.id'));
  assert.ok(emails.includes('nip.198001012005011001@pengurus.simahad.internal'));
  assert.ok(emails.includes('nim.20250101001@mahasantri.simahad.internal'));
  assert.ok(emails.includes('id.7471010101900001@pengurus.simahad.internal'));

  const candidatesForNim = buildCandidateAuthEmailsForIdentifier('2025 0101 001');
  assert.ok(candidatesForNim.includes('nim.20250101001@mahasantri.simahad.internal'));
  assert.deepEqual(buildCandidateAuthEmailsForIdentifier('SUSENLATU971@GMAIL.COM'), ['susenlatu971@gmail.com']);

  const account: UserAccount = {
    id: 'usr_cloud_test',
    uid: 'fb_uid_123',
    email: 'pengurus.test@uinkendari.ac.id',
    nip: '198001012005011001',
    fullName: 'Ust. Pengurus Cloud',
    gender: 'PUTRA',
    phone: '085241000999',
    photoDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',
    role: 'PENGASUH',
    roleLabel: 'Musyrif',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const pubDoc = mapUserPublicDoc(account, 'fb_uid_123');
  const privDoc = mapUserPrivateDoc(account, 'fb_uid_123', {
    salt: '0123456789abcdef0123456789abcdef',
    hash: 'a'.repeat(128),
  });

  // Public doc MUST NOT contain PII, photoDataUrl, or password hashes
  assert.equal('email' in pubDoc, false);
  assert.equal('phone' in pubDoc, false);
  assert.equal('photoDataUrl' in pubDoc, false);
  assert.equal('passwordHash' in pubDoc, false);
  assert.equal(pubDoc.uid, 'fb_uid_123');
  assert.equal(pubDoc.role, 'PENGASUH');

  // Private doc MUST preserve email, NIP, profile photo, and scrypt hash
  assert.equal(privDoc.email, 'pengurus.test@uinkendari.ac.id');
  assert.equal(privDoc.nip, '198001012005011001');
  assert.equal(privDoc.photoDataUrl, account.photoDataUrl);
  assert.equal(privDoc.passwordSalt, '0123456789abcdef0123456789abcdef');
  assert.equal(privDoc.passwordHash, 'a'.repeat(128));
});

test('Google Drive automatic backup helpers filter mutations, build non-destructive multipart uploads, and validate restore payloads', () => {
  // Mutation trigger filtering
  assert.equal(shouldTriggerAutoDriveBackup('/api/users', 'POST'), true);
  assert.equal(shouldTriggerAutoDriveBackup('/api/profile/me', 'PATCH'), true);
  assert.equal(shouldTriggerAutoDriveBackup('/api/facility-reports', 'POST'), true);
  assert.equal(shouldTriggerAutoDriveBackup('/api/admin/media', 'PUT'), true);
  assert.equal(shouldTriggerAutoDriveBackup('/api/state', 'GET'), false);
  assert.equal(shouldTriggerAutoDriveBackup('/api/auth/login', 'POST'), false);
  assert.equal(shouldTriggerAutoDriveBackup('/api/admin/export-backup?silent=1', 'GET'), false);
  assert.equal(shouldTriggerAutoDriveBackup('/api/admin/cloud-push-all', 'POST'), false);

  // Non-destructive timestamped filenames
  assert.equal(
    buildDriveBackupFileName('2026-12-05T10:15:30.000Z', 'AUTO'),
    'SIMAHAD_AutoBackup_2026-12-05_10-15-30UTC.json'
  );
  assert.equal(
    buildDriveBackupFileName('2026-12-05T10:15:30.000Z', 'MANUAL'),
    'SIMAHAD_AutoBackup_2026-12-05_10-15-30UTC_Manual.json'
  );

  // RFC 2046 multipart/related upload body
  const multipart = buildDriveMultipartBody(
    { name: 'SIMAHAD_AutoBackup.json', parents: ['folder_123'] },
    '{"format":"SIMAHAD_BACKUP_V2"}',
    'test_boundary'
  );
  assert.equal(multipart.contentType, 'multipart/related; boundary=test_boundary');
  assert.ok(multipart.body.includes('--test_boundary\r\n'));
  assert.ok(multipart.body.includes('"parents":["folder_123"]'));
  assert.ok(multipart.body.includes('{"format":"SIMAHAD_BACKUP_V2"}'));
  assert.ok(multipart.body.endsWith('\r\n--test_boundary--'));

  // Restore payload validation
  const empty = createEmptyDataset();
  const validWrap = parseDriveBackupPayload(
    JSON.stringify({
      format: 'SIMAHAD_BACKUP_V2',
      exportedAt: '2026-12-05T10:00:00.000Z',
      dataset: empty,
    })
  );
  assert.equal(validWrap.ok, true);
  assert.equal(validWrap.summary?.users, empty.users.length);
  assert.equal(parseDriveBackupPayload('{"invalid":true}').ok, false);
  assert.equal(parseDriveBackupPayload('not-json').ok, false);

  // Retention helper & size formatter
  const prune = selectDriveRetentionToPrune(
    [
      { id: '1', name: 'old.json', createdTime: '2026-01-01T00:00:00Z', modifiedTime: '2026-01-01T00:00:00Z', sizeBytes: 100 },
      { id: '2', name: 'new.json', createdTime: '2026-12-05T00:00:00Z', modifiedTime: '2026-12-05T00:00:00Z', sizeBytes: 200 },
      { id: '3', name: 'mid.json', createdTime: '2026-06-01T00:00:00Z', modifiedTime: '2026-06-01T00:00:00Z', sizeBytes: 150 },
    ],
    2
  );
  assert.deepEqual(prune.map((f) => f.id), ['1']);
  assert.equal(formatFileSizeShort(512), '512 B');
  assert.equal(formatFileSizeShort(2048), '2.0 KB');
});


// ===========================================================================
// PEMBINAAN KEAGAMAAN
// ===========================================================================
import {
  computeMemorizationProgress,
  JUZ_AYAH_COUNTS,
  juzOfAyah,
  SURAHS,
  TOTAL_AYAH,
  validateAyahRange,
} from './quranCatalog';
import {
  buildReligiousStudentSummary,
  canRecordHalaqahMeeting,
  computeMutabaahScore,
  computeTahfidzFinalScore,
  countWeeklyMufradat,
  ensureReligiousCollections,
  gradeTahfidzScore,
  isMutabaahDateEditable,
  summarizeHalaqahForStudent,
} from './religiousCoaching';

test('katalog mushaf: 114 surah, 6.236 ayat, 30 juz utuh', () => {
  assert.equal(SURAHS.length, 114);
  assert.equal(TOTAL_AYAH, 6236);
  assert.equal(JUZ_AYAH_COUNTS.length, 30);
  assert.equal(JUZ_AYAH_COUNTS.reduce((a, b) => a + b, 0), 6236);
  assert.equal(JUZ_AYAH_COUNTS[29], 564); // Juz 30: An-Naba' s.d. An-Nas
  assert.equal(juzOfAyah(2, 141), 1);
  assert.equal(juzOfAyah(2, 142), 2);
  assert.equal(juzOfAyah(114, 6), 30);
});

test('validasi rentang ayat setoran', () => {
  assert.equal(validateAyahRange(1, 1, 7), null);
  assert.match(validateAyahRange(1, 1, 8) ?? '', /7 ayat/);
  assert.ok(validateAyahRange(115, 1, 1));
  assert.ok(validateAyahRange(2, 10, 5));
});

test('progres hafalan menggabungkan rentang tumpang tindih tanpa hitung ganda', () => {
  const p = computeMemorizationProgress([
    { surahNumber: 78, ayahFrom: 1, ayahTo: 20 },
    { surahNumber: 78, ayahFrom: 11, ayahTo: 40 },
  ]);
  assert.equal(p.memorizedAyah, 40);
  assert.deepEqual(p.completedSurahs, [78]);
  assert.equal(p.completedJuz.length, 0);

  const juz30 = SURAHS.filter((s) => s.number >= 78).map((s) => ({ surahNumber: s.number, ayahFrom: 1, ayahTo: s.ayahCount }));
  const full = computeMemorizationProgress(juz30);
  assert.deepEqual(full.completedJuz, [30]);
  assert.equal(full.juzEquivalent, 1);
  assert.equal(full.perJuzPercent[29], 100);
});

test('predikat dan nilai akhir setoran tahfidz', () => {
  assert.equal(computeTahfidzFinalScore(90, 80), 86);
  assert.deepEqual(gradeTahfidzScore(90), { grade: 'Mumtaz', passed: true });
  assert.deepEqual(gradeTahfidzScore(60), { grade: 'Maqbul', passed: true });
  assert.equal(gradeTahfidzScore(59).passed, false);
});

test('skor mutaba’ah: udzur tidak mengurangi, puasa sunnah sebagai bonus', () => {
  const allJamaah = { subuh: 'JAMAAH', dzuhur: 'JAMAAH', ashar: 'JAMAAH', maghrib: 'JAMAAH', isya: 'JAMAAH' } as const;
  const perfect = {
    prayers: allJamaah,
    tilawahPages: 2,
    qiyamulLail: true,
    dhuha: true,
    puasaSunnah: false,
    dzikirPagi: true,
    dzikirPetang: true,
  };
  assert.equal(computeMutabaahScore(perfect, 2), 100);
  assert.equal(computeMutabaahScore({ ...perfect, puasaSunnah: true }, 2), 100);

  const udzur = { ...perfect, prayers: { subuh: 'UDZUR', dzuhur: 'UDZUR', ashar: 'UDZUR', maghrib: 'UDZUR', isya: 'UDZUR' } as const };
  assert.equal(computeMutabaahScore(udzur, 2), 100);

  const empty = {
    prayers: { subuh: 'TIDAK', dzuhur: 'TIDAK', ashar: 'TIDAK', maghrib: 'TIDAK', isya: 'TIDAK' } as const,
    tilawahPages: 0,
    qiyamulLail: false,
    dhuha: false,
    puasaSunnah: false,
    dzikirPagi: false,
    dzikirPetang: false,
  };
  assert.equal(computeMutabaahScore(empty, 2), 0);
});

test('jendela pengisian mutaba’ah: hari ini dan 2 hari sebelumnya', () => {
  assert.equal(isMutabaahDateEditable('2026-12-05', '2026-12-05'), true);
  assert.equal(isMutabaahDateEditable('2026-12-03', '2026-12-05'), true);
  assert.equal(isMutabaahDateEditable('2026-12-02', '2026-12-05'), false);
  assert.equal(isMutabaahDateEditable('2026-12-06', '2026-12-05'), false);
  assert.equal(isMutabaahDateEditable('2026-02-30', '2026-12-05'), false);
});

test('rekap halaqah, mufradat mingguan, dan hak pencatatan pertemuan', () => {
  const meetings = [
    { entries: [{ studentId: 's1', attendance: 'HADIR', score: 80 }] },
    { entries: [{ studentId: 's1', attendance: 'IZIN', score: null }] },
    { entries: [{ studentId: 's1', attendance: 'HADIR', score: 90 }] },
  ] as never;
  assert.deepEqual(summarizeHalaqahForStudent(meetings, 's1'), { meetings: 3, present: 2, attendanceRate: 67, averageScore: 85 });

  const records = [
    { studentId: 's1', recordType: 'SETORAN_MUFRADAT', language: 'ARAB', date: '2026-12-05', wordCount: 10 },
    { studentId: 's1', recordType: 'SETORAN_MUFRADAT', language: 'INGGRIS', date: '2026-11-29', wordCount: 5 },
    { studentId: 's1', recordType: 'SETORAN_MUFRADAT', language: 'ARAB', date: '2026-11-28', wordCount: 99 },
    { studentId: 's1', recordType: 'PELANGGARAN_ZONA', language: 'ARAB', date: '2026-12-04', wordCount: 0 },
  ] as never;
  assert.equal(countWeeklyMufradat(records, 's1', '2026-12-05'), 15);
  assert.equal(countWeeklyMufradat(records, 's1', '2026-12-05', 'ARAB'), 10);

  const group = { teacherId: 'usr_mudabbir_1', dormitoryId: 'dorm_putra' } as never;
  assert.equal(canRecordHalaqahMeeting({ id: 'usr_mudabbir_1', role: 'MUDABBIR' } as never, group), true);
  assert.equal(canRecordHalaqahMeeting({ id: 'usr_mudabbir_2', role: 'MUDABBIR' } as never, group), false);
  assert.equal(canRecordHalaqahMeeting({ id: 'p', role: 'PENGASUH', scopeDormitoryId: 'dorm_putri' } as never, group), false);
  assert.equal(canRecordHalaqahMeeting({ id: 'p', role: 'PENGASUH', scopeDormitoryId: 'dorm_putra' } as never, group), true);
});

test('dataset lama tanpa koleksi keagamaan dinormalisasi aman', () => {
  const legacy = {} as never;
  const normalized = ensureReligiousCollections(legacy);
  assert.deepEqual(normalized.tahfidzRecords, []);
  assert.equal(normalized.religiousSettings.tahfidzTargetJuz, 2);
  const summary = buildReligiousStudentSummary(normalized, 's1', '2026-12-05');
  assert.equal(summary.tahfidz.memorizedAyah, 0);
  assert.equal(summary.mutabaah7d.averageScore, null);
});

test('deduplicateUsers & enforceCoreProtectionInvariants collapse duplicate usr_super_admin rows cleanly', () => {
  const ds = createEmptyDataset();
  const baseSuper = ds.users.find((u) => u.id === PRIMARY_SUPER_ADMIN_ID)!;
  baseSuper.phone = '';
  const dupById: UserAccount = {
    ...baseSuper,
    id: PRIMARY_SUPER_ADMIN_ID,
    uid: 'fb_uid_super_real',
    fullName: 'Administrator Utama',
    nip: '197901012005011001',
    updatedAt: '2026-12-06T00:00:00.000Z',
  };
  const dupByEmail: UserAccount = {
    ...baseSuper,
    id: 'usr_dup_super_extra',
    uid: 'usr_dup_super_extra',
    email: 'SUSENLATU971@GMAIL.COM',
    role: 'SUPER_ADMIN',
    phone: '085241000777',
    updatedAt: '2026-12-05T00:00:00.000Z',
  };
  ds.users.push(dupById, dupByEmail);

  const deduped = deduplicateUsers(ds.users, 'susenlatu971@gmail.com');
  assert.equal(deduped.filter((u) => u.id === PRIMARY_SUPER_ADMIN_ID).length, 1);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].uid, 'fb_uid_super_real');
  assert.equal(deduped[0].nip, '197901012005011001');
  assert.equal(deduped[0].phone, '085241000777');

  enforceCoreProtectionInvariants(ds, 'susenlatu971@gmail.com');
  assert.equal(ds.users.filter((u) => u.id === PRIMARY_SUPER_ADMIN_ID).length, 1);
});

test('normalizeIdentityCode and Firestore payload mappers handle punctuation NIPs and empty strings', () => {
  assert.equal(normalizeIdentityCode('19760512.200501.1.004'), '197605122005011004');
  assert.equal(normalizeIdentityCode('19760512/200501/1/004'), '197605122005011004');

  const pimpinanCheck = validatePengurusAccountInput(
    { staffCategory: 'MUDIR', fullName: 'Dr. Pimpinan Dotted', nip: '19760512.200501.1.004', password: 'Password123!' },
    { requirePassword: true }
  );
  assert.equal(pimpinanCheck.valid, true);
  assert.equal(pimpinanCheck.resolved?.nip, '197605122005011004');
  assert.equal(
    matchesLoginIdentifier({ email: pimpinanCheck.resolved!.email, nip: pimpinanCheck.resolved!.nip }, '19760512.200501.1.004'),
    true
  );

  const empty = createEmptyDataset();
  const instEmpty = buildFirestoreInstitutionPayload({
    ...empty.institution,
    appName: '   ',
    fullName: '',
    unitName: ' ',
    parentInstitution: '',
  });
  assert.equal(instEmpty.appName, 'SIMA’HAD');
  assert.equal(instEmpty.fullName, 'Sistem Informasi Ma’had Al-Jami’ah UIN Kendari');
  assert.equal(instEmpty.unitName, 'UPT. Ma’had Al-Jami’ah');
  assert.equal(instEmpty.parentInstitution, 'Universitas Islam Negeri Kendari');

  const actEmpty = buildFirestoreActivityPayload({
    id: 'act_x',
    title: '  ',
    categoryId: '',
    description: '',
    date: '',
    startTime: '',
    endTime: '',
    location: '',
    picName: '',
    targetScope: 'SEMUA',
    mandatory: false,
    recurrence: 'TUNGGAL',
    attendanceMethod: 'QR_DINAMIS',
    status: 'TERJADWAL',
    createdAt: '',
  });
  assert.equal(actEmpty.title, 'Kegiatan Pembinaan');
  assert.equal(actEmpty.startTime, '05:00');
  assert.equal(actEmpty.endTime, '06:00');

  const annEmpty = buildFirestoreAnnouncementPayload(
    {
      id: 'ann_x',
      title: ' ',
      content: '   ',
      category: 'UMUM',
      targetAudience: 'PUBLIK',
      isPublic: true,
      createdBy: 'usr_1',
      createdByName: 'Admin',
      createdAt: '',
    },
    'uid_1'
  );
  assert.equal(annEmpty.title, 'Pengumuman Ma’had');
  assert.equal(annEmpty.content, 'Informasi resmi UPT. Ma’had Al-Jami’ah UIN Kendari.');
});

test('Official dormitory primary images default to user-supplied campus photos and preserve custom uploads', () => {
  const dorms = buildOfficialDormitories();
  assert.equal(dorms.find((d) => d.id === 'dorm_putra')?.imageUrl, DEFAULT_DORM_PUTRA_IMAGE_URL);
  assert.equal(dorms.find((d) => d.id === 'dorm_putri')?.imageUrl, DEFAULT_DORM_PUTRI_IMAGE_URL);

  assert.equal(
    normalizeDefaultDormitoryImageUrl('dorm_putra', 'PUTRA', '/assets/images/dorm_putra_exterior_1796254993036.jpg'),
    DEFAULT_DORM_PUTRA_IMAGE_URL
  );
  assert.equal(
    normalizeDefaultDormitoryImageUrl('dorm_putri', 'PUTRI', '/src/assets/images/dorm_putri_exterior_1796254994268.jpg'),
    DEFAULT_DORM_PUTRI_IMAGE_URL
  );
  assert.equal(
    normalizeDefaultDormitoryImageUrl('dorm_putra', 'PUTRA', 'data:image/jpeg;base64,CUSTOM_PHOTO'),
    'data:image/jpeg;base64,CUSTOM_PHOTO'
  );
});

test('deduplicateUsers and eligiblePermitReviewers eliminate duplicate usr_2f3e44d32057 keys and extractGoogleErrorSummary avoids raw JSON', () => {
  const ds = createEmptyDataset();
  const basePengasuh: UserAccount = {
    id: 'usr_2f3e44d32057',
    uid: 'usr_2f3e44d32057',
    email: 'musyrif.test@uinkendari.ac.id',
    fullName: 'Ust. Ahmad',
    gender: 'PUTRA',
    phone: '081234567890',
    role: 'PENGASUH',
    roleLabel: 'Musyrif (Pengasuh Putra)',
    status: 'ACTIVE',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
  const duplicateEntry: UserAccount = {
    ...basePengasuh,
    uid: 'fb_uid_google_123',
    updatedAt: '2026-12-08T00:00:00.000Z',
  };
  const deduped = deduplicateUsers([ds.users[0], basePengasuh, duplicateEntry]);
  assert.equal(deduped.filter((u) => u.id === 'usr_2f3e44d32057').length, 1);
  assert.equal(deduped.find((u) => u.id === 'usr_2f3e44d32057')?.uid, 'fb_uid_google_123');

  const reviewers = eligiblePermitReviewers([basePengasuh, duplicateEntry], 'PUTRA');
  assert.equal(reviewers.length, 1);
  assert.equal(reviewers[0].id, 'usr_2f3e44d32057');

  const rawGoogleErr = '{\n  "error": {\n    "code": 400,\n    "message": "INVALID_LOGIN_CREDENTIALS",\n    "status": "INVALID_ARGUMENT"\n  }\n}';
  const summary = extractGoogleErrorSummary(rawGoogleErr);
  assert.equal(summary.includes('"error": {'), false);
  assert.match(summary, /INVALID_LOGIN_CREDENTIALS/);
});

test('19 Ma’had activity categories merge cleanly into legacy datasets and scheduled activities auto-open/close QR sessions in WITA window', () => {
  assert.equal(DEFAULT_MAHAD_ACTIVITY_CATEGORIES.length, 19);

  const empty = createEmptyDataset();
  assert.equal(empty.activityCategories.length, 19);

  const merged = mergeDefaultActivityCategories([
    { id: 'cat_salat', name: 'Salat Berjamaah', mandatoryDefault: true, active: true },
    { id: 'cat_custom', name: 'Kajian Khusus', mandatoryDefault: false, active: true },
  ]);
  assert.equal(merged.length, 20);
  assert.equal(merged.some((c) => c.id === 'cat_custom'), true);
  assert.equal(merged.some((c) => c.id === 'cat_absensi_malam'), true);
  assert.equal(merged.some((c) => c.id === 'cat_muhadhoroh'), true);

  empty.activities.push({
    id: 'act_auto_test',
    title: 'Tahfidz Subuh',
    categoryId: 'cat_tahfiz',
    description: 'Setoran hafalan',
    date: '2026-12-08',
    startTime: '05:00',
    endTime: '06:30',
    location: 'Masjid Ma’had',
    picName: 'Musyrif Putra',
    targetScope: 'PUTRA',
    mandatory: true,
    recurrence: 'TUNGGAL',
    attendanceMethod: 'QR_DINAMIS',
    status: 'TERJADWAL',
    createdAt: '2026-12-07T00:00:00.000Z',
  });

  // Before start (04:30 WITA = 20:30 UTC Dec 7)
  const beforeMs = Date.parse('2026-12-08T04:30:00+08:00');
  assert.equal(syncScheduledActivitiesAndSessions(empty, TEST_SECRET, beforeMs), false);
  assert.equal(empty.activities[0].status, 'TERJADWAL');
  assert.equal(empty.attendanceSessions.length, 0);

  // Inside window (05:15 WITA) -> auto BERLANGSUNG & auto OPEN QR session
  const duringMs = Date.parse('2026-12-08T05:15:00+08:00');
  assert.equal(syncScheduledActivitiesAndSessions(empty, TEST_SECRET, duringMs), true);
  assert.equal(empty.activities[0].status, 'BERLANGSUNG');
  assert.equal(empty.attendanceSessions.length, 1);
  assert.equal(empty.attendanceSessions[0].openedBy, 'system_scheduler');
  assert.equal(empty.attendanceSessions[0].scopeDormitoryId, 'dorm_putra');
  assert.equal(empty.attendanceSessions[0].status, 'OPEN');

  // After end (06:35 WITA) -> auto SELESAI & session auto-closed and reconciled
  const afterMs = Date.parse('2026-12-08T06:35:00+08:00');
  assert.equal(syncScheduledActivitiesAndSessions(empty, TEST_SECRET, afterMs), true);
  assert.equal(empty.activities[0].status, 'SELESAI');
  assert.equal(empty.attendanceSessions[0].status, 'RECONCILED'); // ditutup & direkap otomatis
});
