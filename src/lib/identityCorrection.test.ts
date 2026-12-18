import test from 'node:test';
import assert from 'node:assert/strict';
import { applyStudentIdentityUpdate, checkNimAvailable } from './identityCorrection.ts';
import { matchesLoginIdentifier } from './staffRoles.ts';
import type { SimahadDataset } from '../types/simahad.ts';

function makeDataset() {
  return {
    users: [
      { id: 'u1', studentId: 's1', nim: '2201000001', email: 'a@uin.ac.id', fullName: 'Ahmad', phone: '08111111' },
      { id: 'u2', studentId: 's2', nim: '2201000002', email: 'b@uin.ac.id', fullName: 'Budi', phone: '08222222' },
    ],
    students: [
      { id: 's1', userId: 'u1', nim: '2201000001', email: 'a@uin.ac.id', fullName: 'Ahmad', phone: '08111111', facultyId: 'f1', studyProgramId: 'p1' },
      { id: 's2', userId: 'u2', nim: '2201000002', email: 'b@uin.ac.id', fullName: 'Budi', phone: '08222222', facultyId: 'f1', studyProgramId: 'p1' },
    ],
    registrationRequests: [{ id: 'r1', status: 'MENUNGGU_VERIFIKASI', nim: '2201000009', email: 'c@uin.ac.id' }],
    studyPrograms: [
      { id: 'p1', facultyId: 'f1' },
      { id: 'p2', facultyId: 'f2' },
    ],
    attendanceRecords: [{ id: 'att1', studentId: 's1', nim: '2201000001' }, { id: 'att2', studentId: 's2', nim: '2201000002' }],
    permits: [{ id: 'p', studentId: 's1', nim: '2201000001' }],
  } as unknown as SimahadDataset;
}

test('changing NIM makes the new NIM the login username and updates copies in other records', () => {
  const ds = makeDataset();
  const res = applyStudentIdentityUpdate(ds, 's1', { nim: '2201000011' }, 'now');
  assert.equal(res.ok, true);
  assert.equal(res.ok && res.nimChanged, true);
  assert.equal(res.ok && res.updatedRecords, 2);
  const user = ds.users[0];
  assert.equal(user.nim, '2201000011');
  assert.equal(matchesLoginIdentifier(user, '2201000011'), true);
  assert.equal(matchesLoginIdentifier(user, '2201000001'), false);
  const anyDs = ds as any;
  assert.equal(anyDs.attendanceRecords[0].nim, '2201000011');
  assert.equal(anyDs.attendanceRecords[1].nim, '2201000002'); // other student untouched
  assert.equal(anyDs.permits[0].nim, '2201000011');
});

test('NIM or email already used by another account or pending registration is refused, with nothing changed', () => {
  const ds = makeDataset();
  assert.equal(applyStudentIdentityUpdate(ds, 's1', { nim: '2201000002' }, 'now').ok, false);
  assert.equal(applyStudentIdentityUpdate(ds, 's1', { nim: '2201000009' }, 'now').ok, false);
  assert.equal(applyStudentIdentityUpdate(ds, 's1', { nim: '2201000011', email: 'b@uin.ac.id' }, 'now').ok, false);
  assert.equal(ds.students[0].nim, '2201000001');
  assert.equal(checkNimAvailable(ds, '12 3').ok, false);
});

test('email, name, phone and prodi updates sync to the login account', () => {
  const ds = makeDataset();
  const res = applyStudentIdentityUpdate(
    ds,
    's1',
    { email: 'New@UIN.ac.id', fullName: 'Ahmad Fauzi', phone: '0812345678', facultyId: 'f2', studyProgramId: 'p2' },
    'now'
  );
  assert.equal(res.ok, true);
  assert.equal(ds.users[0].email, 'new@uin.ac.id');
  assert.equal(ds.students[0].email, 'new@uin.ac.id');
  assert.equal(ds.users[0].fullName, 'Ahmad Fauzi');
  assert.equal(ds.students[0].studyProgramId, 'p2');
  assert.equal(applyStudentIdentityUpdate(ds, 's1', { facultyId: 'f1', studyProgramId: 'p2' }, 'now').ok, false);
});

test('saving the same values reports no changes', () => {
  const ds = makeDataset();
  const res = applyStudentIdentityUpdate(ds, 's1', { nim: '2201000001', email: 'a@uin.ac.id' }, 'now');
  assert.equal(res.ok && res.changes.length, 0);
});
