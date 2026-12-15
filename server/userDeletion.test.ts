import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyDataset } from './demoSeed.ts';
import { canDeleteUserAccount, removeUserAccountFromDataset } from './userDeletion.ts';
import { PRIMARY_SUPER_ADMIN_ID } from '../src/lib/dataProtection.ts';
import type { UserAccount } from '../src/types/simahad.ts';

function makeUser(overrides: Partial<UserAccount>): UserAccount {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id: 'usr_test_1',
    uid: 'usr_test_1',
    email: 'santri@example.com',
    fullName: 'Santri Uji',
    gender: 'PUTRA',
    phone: '081234567890',
    role: 'MAHASANTRI',
    roleLabel: 'Mahasantri Putra',
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test('canDeleteUserAccount: SUPER_ADMIN and ADMIN_OPERATOR can delete ACTIVE and INACTIVE non-Super-Admin users', () => {
  const superAdmin = makeUser({ id: PRIMARY_SUPER_ADMIN_ID, role: 'SUPER_ADMIN' });
  const adminOp = makeUser({ id: 'usr_admin_op', role: 'ADMIN_OPERATOR' });
  const activeSantri = makeUser({ id: 'usr_s1', role: 'MAHASANTRI', status: 'ACTIVE' });
  const inactiveSantri = makeUser({ id: 'usr_s2', role: 'MAHASANTRI', status: 'INACTIVE' });
  const suspendedStaff = makeUser({ id: 'usr_p1', role: 'PENGASUH', status: 'SUSPENDED' });
  const secondarySuper = makeUser({ id: 'usr_super_2', role: 'SUPER_ADMIN', status: 'ACTIVE' });

  assert.equal(canDeleteUserAccount(superAdmin, activeSantri).allowed, true);
  assert.equal(canDeleteUserAccount(superAdmin, inactiveSantri).allowed, true);
  assert.equal(canDeleteUserAccount(superAdmin, suspendedStaff).allowed, true);
  assert.equal(canDeleteUserAccount(superAdmin, secondarySuper).allowed, true);

  assert.equal(canDeleteUserAccount(adminOp, activeSantri).allowed, true);
  assert.equal(canDeleteUserAccount(adminOp, inactiveSantri).allowed, true);
  assert.equal(canDeleteUserAccount(adminOp, suspendedStaff).allowed, true);
});

test('canDeleteUserAccount: blocks self-delete, primary super admin, admin deleting super admin, and non-admins', () => {
  const superAdmin = makeUser({ id: PRIMARY_SUPER_ADMIN_ID, role: 'SUPER_ADMIN' });
  const secondarySuper = makeUser({ id: 'usr_super_2', role: 'SUPER_ADMIN' });
  const adminOp = makeUser({ id: 'usr_admin_op', role: 'ADMIN_OPERATOR' });
  const pengasuh = makeUser({ id: 'usr_pengasuh', role: 'PENGASUH' });
  const target = makeUser({ id: 'usr_target', role: 'MAHASANTRI' });

  // Self-delete blocked
  assert.equal(canDeleteUserAccount(superAdmin, superAdmin).allowed, false);
  assert.equal(canDeleteUserAccount(adminOp, adminOp).allowed, false);

  // Primary super admin protected even from secondary super admin
  assert.equal(canDeleteUserAccount(secondarySuper, superAdmin).allowed, false);

  // Admin operator cannot delete any super admin
  assert.equal(canDeleteUserAccount(adminOp, secondarySuper).allowed, false);
  assert.equal(canDeleteUserAccount(adminOp, superAdmin).allowed, false);

  // Non-admin roles cannot delete anyone
  assert.equal(canDeleteUserAccount(pengasuh, target).allowed, false);
});

test('removeUserAccountFromDataset cleans user, password, linked student, pending regs, resets, and frees email/NIM for re-registration', () => {
  const dataset = createEmptyDataset();
  const now = '2026-01-02T00:00:00.000Z';

  const targetUser = makeUser({
    id: 'usr_mistake_1',
    uid: 'fb_uid_mistake_1',
    email: 'salah.verif@example.com',
    nim: '2025010199',
    studentId: 'stu_mistake_1',
    role: 'MAHASANTRI',
    status: 'ACTIVE',
  });
  dataset.users.push(targetUser);

  dataset.students.push({
    id: 'stu_mistake_1',
    userId: 'usr_mistake_1',
    nim: '2025010199',
    fullName: 'Santri Salah Verifikasi',
    gender: 'PUTRA',
    birthPlaceDate: '',
    religion: 'Islam',
    citizenship: 'WNI',
    facultyId: 'fac_ftik',
    studyProgramId: 'prodi_pai',
    cohort: '2025',
    phone: '081234567890',
    email: 'salah.verif@example.com',
    kipStatus: 'AKTIF_KIP',
    entryYear: '2025',
    coachingPeriod: '2025/2026',
    coachingStatus: 'AKTIF',
    dormitoryId: 'dorm_putra',
    floorId: 'flr_p1',
    roomId: 'rm_p1_101',
    mentorId: '',
    floorLeaderId: '',
    coachingGroupId: '',
    address: '',
    province: 'Sulawesi Tenggara',
    emergencyContact: '',
    guardianContact: '',
    createdAt: now,
    updatedAt: now,
  });

  dataset.registrationRequests.push(
    {
      id: 'reg_approved_1',
      ticketCode: 'REG-2026-0001',
      fullName: 'Santri Salah Verifikasi',
      email: 'salah.verif@example.com',
      nim: '2025010199',
      phone: '081234567890',
      gender: 'PUTRA',
      requestedRole: 'MAHASANTRI',
      status: 'DISETUJUI',
      reviewNote: 'Disetujui sebelumnya',
      createdAt: now,
    },
    {
      id: 'reg_pending_1',
      ticketCode: 'REG-2026-0002',
      fullName: 'Santri Salah Verifikasi',
      email: 'salah.verif@example.com',
      nim: '2025010199',
      phone: '081234567890',
      gender: 'PUTRA',
      requestedRole: 'MAHASANTRI',
      status: 'MENUNGGU_VERIFIKASI',
      createdAt: now,
    }
  );

  dataset.passwordResetRequests.push({
    id: 'rst_1',
    ticketCode: 'RST-2026-0001',
    identifier: 'salah.verif@example.com',
    matchedUserId: 'usr_mistake_1',
    matchedUserName: 'Santri Salah Verifikasi',
    matchedUserRole: 'MAHASANTRI',
    reason: 'Lupa sandi',
    status: 'MENUNGGU_VERIFIKASI',
    createdAt: now,
  });

  dataset.notifications.push({
    id: 'ntf_1',
    userId: 'usr_mistake_1',
    title: 'Selamat datang',
    message: 'Akun aktif',
    type: 'TINDAK_LANJUT',
    read: false,
    createdAt: now,
  });

  const userPasswordRecords = new Map<string, string>([
    ['usr_mistake_1', 'hash_1'],
    ['fb_uid_mistake_1', 'hash_1'],
  ]);
  const pendingRegistrationPasswords = new Map<string, string>([['reg_pending_1', 'hash_pending']]);

  const summary = removeUserAccountFromDataset(
    dataset,
    'usr_mistake_1',
    { userPasswordRecords, pendingRegistrationPasswords },
    'Admin Operator'
  );

  assert.ok(summary);
  assert.equal(summary.deletedUser.email, 'salah.verif@example.com');
  assert.equal(summary.removedStudentId, 'stu_mistake_1');
  assert.deepEqual(summary.removedPendingRegistrationIds, ['reg_pending_1']);
  assert.deepEqual(summary.updatedApprovedRegistrationIds, ['reg_approved_1']);
  assert.equal(summary.removedPasswordResetCount, 1);
  assert.equal(summary.removedNotificationCount, 1);

  // Confirm email and NIM are completely free for re-registration
  assert.equal(dataset.users.some((u) => u.email === 'salah.verif@example.com'), false);
  assert.equal(dataset.students.some((s) => s.nim === '2025010199'), false);
  assert.equal(
    dataset.registrationRequests.some(
      (r) => r.status === 'MENUNGGU_VERIFIKASI' && r.email === 'salah.verif@example.com'
    ),
    false
  );
  assert.equal(userPasswordRecords.size, 0);
  assert.equal(pendingRegistrationPasswords.size, 0);
  assert.equal(dataset.passwordResetRequests.length, 0);
  assert.equal(dataset.notifications.length, 0);

  // Approved registration retains audit note
  const approvedReg = dataset.registrationRequests.find((r) => r.id === 'reg_approved_1');
  assert.ok(approvedReg?.reviewNote?.includes('[Akun dihapus oleh Admin Operator]'));
});
