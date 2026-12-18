import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInterestBreakdown } from './interestBreakdown.ts';
import type { Student } from '../types/simahad.ts';

function stu(id: string, gender: 'PUTRA' | 'PUTRI', extra: Partial<Student>): Student {
  return { id, nim: id, fullName: `Nama ${id}`, gender, ...extra } as Student;
}

const students = [
  stu('a', 'PUTRA', {
    quranMemorizationCategory: '5 Juz',
    hadithMemorizationCategory: 'Tidak Ada',
    foreignLanguages: ['Bahasa Arab', 'Bahasa Inggris'],
    sportsInterest: 'Futsal, Bulu Tangkis',
  }),
  stu('b', 'PUTRI', {
    quranMemorizationCategory: '5 Juz',
    hadithMemorizationCategory: 'Lainnya',
    hadithMemorizationCustom: 'Arbain Nawawi',
    foreignLanguages: ['Lainnya'],
    foreignLanguageCustom: 'Bahasa Jepang',
    sportsInterest: 'Futsal, Lainnya (Sepak Takraw)',
  }),
  stu('c', 'PUTRA', {}),
];

test('one sheet per chosen branch; empty branches and "Tidak Ada" get no sheet', () => {
  const { branches } = buildInterestBreakdown(students);
  const names = branches.map((b) => b.sheetName);
  assert.deepEqual(names, [
    'Quran 5 Juz',
    'Hadits Lainnya',
    'Bahasa Inggris',
    'Bahasa Arab',
    'Bahasa Lainnya',
    'Futsal',
    'Bulu Tangkis',
    'Olahraga Lainnya',
  ]);
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.every((n) => n.length <= 31 && !/[\\/*?:[\]]/.test(n)));
});

test('a student with several sports/languages appears in each branch, with "Lainnya" detail', () => {
  const { branches } = buildInterestBreakdown(students);
  const futsal = branches.find((b) => b.sheetName === 'Futsal')!;
  assert.deepEqual(futsal.members.map((m) => m.student.id), ['a', 'b']);
  const other = branches.find((b) => b.sheetName === 'Olahraga Lainnya')!;
  assert.equal(other.members[0].detail, 'Sepak Takraw');
  const lang = branches.find((b) => b.sheetName === 'Bahasa Lainnya')!;
  assert.equal(lang.members[0].detail, 'Bahasa Jepang');
});

test('recap counts per branch with putra/putri split, including unfilled entries', () => {
  const { recap } = buildInterestBreakdown(students);
  const quran5 = recap.find((r) => r.category === 'Hafalan Al-Qur’an' && r.branch === '5 Juz')!;
  assert.deepEqual([quran5.total, quran5.putra, quran5.putri], [2, 1, 1]);
  const quranUnfilled = recap.find((r) => r.category === 'Hafalan Al-Qur’an' && r.branch === 'Belum Diisi')!;
  assert.equal(quranUnfilled.total, 1);
  assert.equal(quranUnfilled.sheetName, '');
  const noneHadith = recap.find((r) => r.category === 'Hafalan Hadits' && r.branch === 'Tidak Ada')!;
  assert.equal(noneHadith.total, 1);
  // Pilihan resmi yang belum dipilih siapa pun tetap tampil dengan jumlah 0.
  const renang = recap.find((r) => r.branch === 'Renang')!;
  assert.equal(renang.total, 0);
});
