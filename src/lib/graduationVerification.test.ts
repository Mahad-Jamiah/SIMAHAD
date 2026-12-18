import test from 'node:test';
import assert from 'node:assert/strict';
import {
  approveGraduationSubmission,
  isGraduationPending,
  rejectGraduationSubmission,
  revertAlumniToActive,
  storeGraduationSubmission,
} from './graduationVerification.ts';
import type { GraduationOutputRecord, Student } from '../types/simahad.ts';

function makeDataset() {
  const student = {
    id: 'stu1',
    userId: 'usr1',
    nim: '2201010001',
    fullName: 'Ahmad',
    gender: 'PUTRA',
    dormitoryId: 'dorm_putra',
    floorId: 'fl1',
    roomId: 'room1',
    coachingStatus: 'AKTIF',
    graduationFormUnlocked: true,
    phone: '0811',
  } as unknown as Student;
  return {
    students: [student],
    users: [{ id: 'usr1', studentId: 'stu1', role: 'MAHASANTRI', roleLabel: 'Mahasantri' }] as any[],
    rooms: [{ id: 'room1', dormitoryId: 'dorm_putra', floorId: 'fl1', roomNumber: '7', capacity: 4, occupiedCount: 1 }] as any[],
    floors: [{ id: 'fl1', dormitoryId: 'dorm_putra', name: 'Lantai 1' }] as any[],
    dormitories: [{ id: 'dorm_putra', name: 'Asrama Putra' }] as any[],
  };
}

const record = (year: string, at: string) =>
  ({ submittedAt: at, graduationYear: year, coachingDuration: '1_TAHUN', postGradPhone: '0899' }) as unknown as GraduationOutputRecord;

test('submitting keeps the student active in their room, and edits keep the first submit time', () => {
  const ds = makeDataset();
  const s = ds.students[0];
  assert.equal(storeGraduationSubmission(s, record('2026', 't1'), 't1'), 'CREATED');
  assert.equal(isGraduationPending(s), true);
  assert.equal(s.coachingStatus, 'AKTIF');
  assert.equal(s.roomId, 'room1');
  assert.equal(ds.users[0].role, 'MAHASANTRI');
  assert.equal(storeGraduationSubmission(s, record('2027', 't2'), 't2'), 'UPDATED');
  assert.equal(s.graduationSubmission!.graduationYear, '2027');
  assert.equal(s.graduationSubmission!.submittedAt, 't1');
  assert.equal(s.graduationSubmission!.lastEditedAt, 't2');
});

test('approval converts to alumni and releases the room', () => {
  const ds = makeDataset();
  const s = ds.students[0];
  storeGraduationSubmission(s, record('2026', 't1'), 't1');
  const res = approveGraduationSubmission(ds, s, 't3');
  assert.equal(res.ok, true);
  assert.equal(s.coachingStatus, 'SELESAI');
  assert.equal(s.graduationSubmission, undefined);
  assert.equal(s.graduationOutput!.releasedRoomNumber, '7');
  assert.equal(s.roomId, '');
  assert.equal(ds.users[0].role, 'ALUMNI');
  assert.equal(ds.rooms[0].occupiedCount, 0);
  assert.equal(approveGraduationSubmission(ds, s, 't4').ok, false);
});

test('rejection clears the submission and re-locks the form', () => {
  const ds = makeDataset();
  const s = ds.students[0];
  storeGraduationSubmission(s, record('2026', 't1'), 't1');
  assert.equal(rejectGraduationSubmission(s, 't2').ok, true);
  assert.equal(s.graduationSubmission, undefined);
  assert.equal(s.graduationFormUnlocked, false);
  assert.equal(s.coachingStatus, 'AKTIF');
  assert.equal(rejectGraduationSubmission(s, 't3').ok, false);
});

test('revert restores an accidental alumni to active in the old room', () => {
  const ds = makeDataset();
  const s = ds.students[0];
  storeGraduationSubmission(s, record('2026', 't1'), 't1');
  approveGraduationSubmission(ds, s, 't2');
  const res = revertAlumniToActive(ds, s, 't3');
  assert.equal(res.ok, true);
  assert.equal(res.ok && res.roomRestored, true);
  assert.equal(s.coachingStatus, 'AKTIF');
  assert.equal(s.graduationOutput, undefined);
  assert.equal(s.roomId, 'room1');
  assert.equal(ds.users[0].role, 'MAHASANTRI');
  assert.equal(ds.rooms[0].occupiedCount, 1);
});

test('revert leaves the room empty when the old room is full', () => {
  const ds = makeDataset();
  const s = ds.students[0];
  storeGraduationSubmission(s, record('2026', 't1'), 't1');
  approveGraduationSubmission(ds, s, 't2');
  ds.rooms[0].capacity = 1;
  ds.students.push({ id: 'other', roomId: 'room1', coachingStatus: 'AKTIF' } as unknown as Student);
  const res = revertAlumniToActive(ds, s, 't3');
  assert.equal(res.ok && res.roomRestored, false);
  assert.equal(s.roomId, '');
  assert.equal(s.coachingStatus, 'AKTIF');
});
