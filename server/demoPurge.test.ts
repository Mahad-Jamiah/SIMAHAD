import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyDataset, createSyntheticDemoDataset } from './demoSeed.ts';
import { countDemoUsers, purgeSyntheticDemoData } from './demoPurge.ts';

test('removes every demo account and its data while keeping real data', () => {
  const demo = createSyntheticDemoDataset('secret');
  const empty = createEmptyDataset();
  const ds = createSyntheticDemoDataset('secret');

  // Data nyata yang ditambahkan Super Admin di atas data demo.
  const realUser = { ...ds.users.find((u) => u.role === 'PENGASUH')!, id: 'usr_9f2a1c', email: 'nyata@uin.ac.id', fullName: 'Ust. Nyata' };
  const realStudentUser = { ...ds.users.find((u) => u.role === 'MAHASANTRI')!, id: 'usr_77ab01', studentId: 'stu_77ab01' };
  const realStudent = { ...ds.students[0], id: 'stu_77ab01', userId: 'usr_77ab01', fullName: 'Mahasantri Nyata' };
  ds.users.push(realUser, realStudentUser);
  ds.students.push(realStudent);
  ds.tahfidzRecords.push({ ...ds.tahfidzRecords[0], id: 'thf_real1', studentId: 'stu_77ab01' });
  // Notifikasi baru untuk akun demo (dibuat saat uji coba) juga harus hilang.
  ds.notifications.push({ id: 'ntf_new', userId: 'usr_stu_001', title: 't', message: 'm', type: 'IZIN', read: false, createdAt: '' });
  // Kelompok halaqah nyata berisi anggota demo dan nyata.
  const group = { ...ds.halaqahGroups[0], id: 'hlq_real', members: [...ds.halaqahGroups[0].members, { studentId: 'stu_77ab01', studentName: 'Mahasantri Nyata', nim: '1' }] };
  ds.halaqahGroups.push(group);
  const institutionBefore = JSON.stringify(ds.institution);

  assert.equal(countDemoUsers(ds, demo, empty), 134);
  const result = purgeSyntheticDemoData(ds, demo, empty);

  assert.equal(result.removedUsers, 134);
  assert.equal(result.removedStudents, 120);
  assert.deepEqual(ds.users.map((u) => u.id).sort(), ['usr_77ab01', 'usr_9f2a1c', 'usr_super_admin']);
  assert.deepEqual(ds.students.map((s) => s.id), ['stu_77ab01']);
  assert.deepEqual(ds.tahfidzRecords.map((r) => r.id), ['thf_real1']);
  assert.equal(ds.notifications.length, 0);
  assert.equal(ds.attendances.length, 0);
  assert.equal(ds.letters.length, 0);
  assert.deepEqual(ds.halaqahGroups.map((g) => g.id), ['hlq_real']);
  assert.deepEqual(ds.halaqahGroups[0].members.map((m) => m.studentId), ['stu_77ab01']);
  // Data acuan & identitas lembaga tetap.
  assert.equal(ds.rooms.length, demo.rooms.length);
  assert.equal(ds.activityCategories.length, demo.activityCategories.length);
  assert.equal(JSON.stringify(ds.institution), institutionBefore);
  assert.equal(ds.demoSeeded, false);

  // Idempoten: dijalankan lagi tidak menghapus apa pun.
  const again = purgeSyntheticDemoData(ds, demo, empty);
  assert.equal(again.removedUsers + again.removedStudents + again.removedRecords, 0);
  assert.equal(countDemoUsers(ds, demo, empty), 0);
});
