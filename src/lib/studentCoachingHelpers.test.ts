import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterActivitiesForView,
  formatForeignLanguages,
  formatHadithMemorization,
  formatQuranMemorization,
  getAttendanceBasisActivitiesForStudent,
  isActivityVisibleToStudent,
  validateParentWhatsappNumbers,
  validateStudentInterests,
} from './studentCoachingHelpers.ts';

test('validateStudentInterests supports preset categories and manual Lainnya inputs', () => {
  const validPreset = validateStudentInterests({
    quranMemorizationCategory: '10 Juz',
    hadithMemorizationCategory: '25 Hadits',
    foreignLanguages: ['Bahasa Arab', 'Bahasa Inggris'],
    sportsInterest: 'Futsal dan Bulu Tangkis',
  });
  assert.equal(validPreset.ok, true);
  if (validPreset.ok) {
    assert.equal(validPreset.data.quranMemorizationCategory, '10 Juz');
    assert.equal(validPreset.data.hadithMemorizationCategory, '25 Hadits');
    assert.deepEqual(validPreset.data.foreignLanguages, ['Bahasa Arab', 'Bahasa Inggris']);
    assert.equal(validPreset.data.sportsInterest, 'Futsal dan Bulu Tangkis');
  }

  const missingCustomQuran = validateStudentInterests({
    quranMemorizationCategory: 'Lainnya',
    quranMemorizationCustom: '   ',
    hadithMemorizationCategory: '5 Hadits',
  });
  assert.equal(missingCustomQuran.ok, false);

  const missingCustomHadith = validateStudentInterests({
    quranMemorizationCategory: '5 Juz',
    hadithMemorizationCategory: 'Lainnya',
    hadithMemorizationCustom: '',
  });
  assert.equal(missingCustomHadith.ok, false);

  const missingCustomLang = validateStudentInterests({
    quranMemorizationCategory: '15 Juz',
    hadithMemorizationCategory: '10 Hadits',
    foreignLanguages: ['Lainnya'],
    foreignLanguageCustom: '',
  });
  assert.equal(missingCustomLang.ok, false);

  const validCustomAll = validateStudentInterests({
    quranMemorizationCategory: 'Lainnya',
    quranMemorizationCustom: '3 Juz (Juz 28-30)',
    hadithMemorizationCategory: 'Lainnya',
    hadithMemorizationCustom: '42 Hadits Arba’in Nawawi',
    foreignLanguages: ['Bahasa Arab', 'Lainnya'],
    foreignLanguageCustom: 'Bahasa Turki',
    sportsInterest: 'Memanah & Renang',
  });
  assert.equal(validCustomAll.ok, true);
  if (validCustomAll.ok) {
    assert.equal(
      formatQuranMemorization(validCustomAll.data.quranMemorizationCategory, validCustomAll.data.quranMemorizationCustom),
      'Lainnya: 3 Juz (Juz 28-30)'
    );
    assert.equal(
      formatHadithMemorization(validCustomAll.data.hadithMemorizationCategory, validCustomAll.data.hadithMemorizationCustom),
      'Lainnya: 42 Hadits Arba’in Nawawi'
    );
    assert.equal(
      formatForeignLanguages(validCustomAll.data.foreignLanguages, validCustomAll.data.foreignLanguageCustom),
      'Bahasa Arab, Lainnya (Bahasa Turki)'
    );
  }
});

test('validateParentWhatsappNumbers requires both parents and rejects numbers matching student phone', () => {
  assert.equal(
    validateParentWhatsappNumbers({ studentPhone: '085241000111', fatherPhone: '', motherPhone: '085341000222' }).ok,
    false
  );
  assert.equal(
    validateParentWhatsappNumbers({ studentPhone: '085241000111', fatherPhone: '081241000333', motherPhone: '' }).ok,
    false
  );
  // Same number normalized (+62852... vs 0852...) must be rejected
  const dupFather = validateParentWhatsappNumbers({
    studentPhone: '085241000111',
    fatherPhone: '+62 852-4100-0111',
    motherPhone: '085341000222',
  });
  assert.equal(dupFather.ok, false);

  const dupMother = validateParentWhatsappNumbers({
    studentPhone: '6285241000111',
    fatherPhone: '081241000333',
    motherPhone: '085241000111',
  });
  assert.equal(dupMother.ok, false);

  const okRes = validateParentWhatsappNumbers({
    studentPhone: '085241000111',
    fatherPhone: '081241000333',
    motherPhone: '+62 853 4100 0222',
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.fatherNorm, '6281241000333');
    assert.equal(okRes.motherNorm, '6285341000222');
  }
});

test('activity visibility respects targetScope and attendance basis surfaces newly scheduled activities', () => {
  const putraFloor1 = { gender: 'PUTRA' as const, floorId: 'floor_putra_1' };
  const putriFloor1 = { gender: 'PUTRI' as const, floorId: 'floor_putri_1' };

  const activities = [
    { id: 'a1', date: '2026-12-07', startTime: '05:00', recurrence: 'HARIAN' as const, status: 'TERJADWAL' as const, targetScope: 'SEMUA' as const },
    { id: 'a2', date: '2026-12-12', startTime: '19:30', recurrence: 'TUNGGAL' as const, status: 'TERJADWAL' as const, targetScope: 'PUTRA' as const },
    { id: 'a3', date: '2026-12-07', startTime: '16:00', recurrence: 'TUNGGAL' as const, status: 'BERLANGSUNG' as const, targetScope: 'LANTAI' as const, targetFloorId: 'floor_putri_1' },
    { id: 'a4', date: '2026-12-07', startTime: '08:00', recurrence: 'TUNGGAL' as const, status: 'DIBATALKAN' as const, targetScope: 'SEMUA' as const },
  ];

  assert.equal(isActivityVisibleToStudent(activities[1], putraFloor1), true);
  assert.equal(isActivityVisibleToStudent(activities[1], putriFloor1), false);
  assert.equal(isActivityVisibleToStudent(activities[2], putraFloor1), false);
  assert.equal(isActivityVisibleToStudent(activities[2], putriFloor1), true);

  const putraViewAll = filterActivitiesForView(activities, 'SEMUA', putraFloor1, '2026-12-07');
  assert.deepEqual(putraViewAll.map((a) => a.id), ['a1', 'a2', 'a4']);

  const putraAttendanceBasis = getAttendanceBasisActivitiesForStudent(activities, putraFloor1);
  assert.deepEqual(putraAttendanceBasis.map((a) => a.id), ['a2', 'a1']);

  const putriAttendanceBasis = getAttendanceBasisActivitiesForStudent(activities, putriFloor1);
  assert.deepEqual(putriAttendanceBasis.map((a) => a.id), ['a3', 'a1']);
});
