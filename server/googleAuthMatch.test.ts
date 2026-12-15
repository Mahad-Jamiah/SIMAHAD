import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyDataset } from './demoSeed.ts';
import { buildCandidateAuthEmailsForIdentifier, buildSyntheticAuthEmails } from './firestoreCloud.ts';
import { findUserByVerifiedGoogleEmail, isTrustedVerifiedFirebasePayload } from './googleAuthMatch.ts';
import type { UserAccount } from '../src/types/simahad.ts';

function makeUser(overrides: Partial<UserAccount>): UserAccount {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id: 'usr_g_1',
    uid: 'usr_g_1',
    email: 'santri.google@gmail.com',
    fullName: 'Santri Google',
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

test('buildSyntheticAuthEmails never registers real external Gmail directly into Firebase Email/Password provider', () => {
  const aliases = buildSyntheticAuthEmails({
    email: 'susenlatu971@gmail.com',
    nip: '198001012005011001',
    nim: undefined,
    identityNumber: undefined,
  });

  // Must NOT contain the raw real Gmail (prevents Google Sign-In collision!)
  assert.equal(aliases.includes('susenlatu971@gmail.com'), false);
  // Must contain a deterministic synthetic @manual.simahad.internal alias + NIP alias
  assert.equal(aliases.some((a) => a.startsWith('email.') && a.endsWith('@manual.simahad.internal')), true);
  assert.equal(aliases.includes('nip.198001012005011001@pengurus.simahad.internal'), true);

  // Manual login lookup candidates should include the exact same synthetic alias first
  const candidates = buildCandidateAuthEmailsForIdentifier('SUSENLATU971@gmail.com');
  assert.equal(candidates[0], aliases.find((a) => a.startsWith('email.')));
  assert.equal(candidates.includes('susenlatu971@gmail.com'), true);
});

test('isTrustedVerifiedFirebasePayload trusts Google sign-in provider and verified emails, rejects unverified password tokens', () => {
  assert.equal(
    isTrustedVerifiedFirebasePayload({
      sub: 'uid_1',
      email: 'susenlatu971@gmail.com',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    }),
    true
  );

  // Even if legacy password linking reset email_verified, google.com provider is cryptographically verified by Google
  assert.equal(
    isTrustedVerifiedFirebasePayload({
      sub: 'uid_1',
      email: 'susenlatu971@gmail.com',
      email_verified: false,
      firebase: { sign_in_provider: 'google.com' },
    }),
    true
  );

  // Unverified password-only token MUST be rejected
  assert.equal(
    isTrustedVerifiedFirebasePayload({
      sub: 'uid_2',
      email: 'spoof@gmail.com',
      email_verified: false,
      firebase: { sign_in_provider: 'password' },
    }),
    false
  );
});

test('findUserByVerifiedGoogleEmail matches user email, primary super admin, linked student email, and pending registrations', () => {
  const dataset = createEmptyDataset();
  const santri = makeUser({
    id: 'usr_s1',
    email: '  Santri.Aktif@Gmail.com ',
    studentId: 'stu_s1',
  });
  const santriViaStudent = makeUser({
    id: 'usr_s2',
    email: 'nim.202501@mahasantri.simahad.internal',
    studentId: 'stu_s2',
  });
  dataset.users.push(santri, santriViaStudent);
  dataset.students.push({
    id: 'stu_s2',
    userId: 'usr_s2',
    nim: '2025010099',
    fullName: 'Santri Dua',
    gender: 'PUTRA',
    birthPlaceDate: '',
    religion: 'Islam',
    citizenship: 'WNI',
    facultyId: 'fac_ftik',
    studyProgramId: 'prodi_pai',
    cohort: '2025',
    phone: '0812',
    email: 'santri.dua@gmail.com',
    kipStatus: 'AKTIF_KIP',
    entryYear: '2025',
    coachingPeriod: '2025/2026',
    coachingStatus: 'AKTIF',
    dormitoryId: 'dorm_putra',
    floorId: '',
    roomId: '',
    mentorId: '',
    floorLeaderId: '',
    coachingGroupId: '',
    address: '',
    province: 'Sulawesi Tenggara',
    emergencyContact: '',
    guardianContact: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  dataset.registrationRequests.push({
    id: 'reg_pending',
    ticketCode: 'REG-2026-9999',
    fullName: 'Calon Santri',
    email: 'calon.santri@gmail.com',
    phone: '0812',
    gender: 'PUTRA',
    requestedRole: 'MAHASANTRI',
    status: 'MENUNGGU_VERIFIKASI',
    createdAt: '2026-01-01T00:00:00.000Z',
  });

  // Case-insensitive + trimmed match
  const r1 = findUserByVerifiedGoogleEmail(dataset, 'santri.aktif@gmail.com', 'susenlatu971@gmail.com');
  assert.equal(r1.user?.id, 'usr_s1');
  assert.equal(r1.matchedVia, 'USER_EMAIL');

  // Primary Super Admin match
  const rSuper = findUserByVerifiedGoogleEmail(dataset, 'susenlatu971@gmail.com', 'susenlatu971@gmail.com');
  assert.equal(rSuper.user?.role, 'SUPER_ADMIN');

  // Student biodata email fallback match
  const rStu = findUserByVerifiedGoogleEmail(dataset, 'santri.dua@gmail.com', 'susenlatu971@gmail.com');
  assert.equal(rStu.user?.id, 'usr_s2');
  assert.equal(rStu.matchedVia, 'STUDENT_EMAIL');

  // Pending registration feedback
  const rPending = findUserByVerifiedGoogleEmail(dataset, 'calon.santri@gmail.com', 'susenlatu971@gmail.com');
  assert.equal(rPending.user, null);
  assert.equal(rPending.pendingRegistration?.ticketCode, 'REG-2026-9999');
});
