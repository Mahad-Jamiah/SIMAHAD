import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MAHAD_ACTIVITY_CATEGORIES,
  mergeDefaultActivityCategories,
} from './activitySchedule';
import {
  buildGraduationOutputRecord,
  computeGraduationComparison,
  isAlumniStudent,
  parseHadithCountEstimate,
  parseQuranJuzEstimate,
  validateGraduationOutputInput,
} from './alumniOutput';
import { buildStyledExcelWorkbook } from './excelExport';
import type { Student } from '../types/simahad';

test('activity categories include Absensi Malam and place Kegiatan Lainnya at the end', () => {
  assert.ok(
    DEFAULT_MAHAD_ACTIVITY_CATEGORIES.some(
      (c) => c.id === 'cat_absensi_malam' && c.name === 'Absensi Malam & Cek Kehadiran Asrama'
    )
  );
  const lastDefault = DEFAULT_MAHAD_ACTIVITY_CATEGORIES[DEFAULT_MAHAD_ACTIVITY_CATEGORIES.length - 1];
  assert.equal(lastDefault.id, 'cat_lain');
  assert.equal(lastDefault.name, 'Kegiatan Lainnya');

  const merged = mergeDefaultActivityCategories([
    { id: 'cat_lain', name: 'Lain-lain', mandatoryDefault: false, active: true },
    { id: 'cat_salat', name: 'Salat Berjamaah & Qiyamul Lail', mandatoryDefault: true, active: true },
  ]);
  assert.ok(merged.some((c) => c.id === 'cat_absensi_malam'));
  const lastMerged = merged[merged.length - 1];
  assert.equal(lastMerged.id, 'cat_lain');
  assert.equal(lastMerged.name, 'Kegiatan Lainnya');
});

test('graduation comparison computes entry vs exit improvements accurately (20 Juz -> 30 Juz)', () => {
  assert.equal(parseQuranJuzEstimate('20 Juz'), 20);
  assert.equal(parseQuranJuzEstimate('Lainnya', '3,5 juz'), 3.5);
  assert.equal(parseQuranJuzEstimate('Lainnya', 'Belum ada'), 0);
  assert.equal(parseHadithCountEstimate('25 Hadits'), 25);
  assert.equal(parseHadithCountEstimate('Lainnya', '120 hadits'), 120);

  const cmp = computeGraduationComparison(
    {
      quranCategory: '20 Juz',
      hadithCategory: '25 Hadits',
      foreignLanguages: ['Bahasa Arab'],
    },
    {
      quranCategory: '30 Juz',
      hadithCategory: '100 Hadits',
      foreignLanguages: ['Bahasa Arab', 'Bahasa Inggris'],
    }
  );

  assert.equal(cmp.quranDelta, 10);
  assert.equal(cmp.quranDeltaLabel, '+10 Juz (Meningkat)');
  assert.equal(cmp.hadithDelta, 75);
  assert.equal(cmp.hadithDeltaLabel, '+75 Hadits (Meningkat)');
  assert.equal(cmp.languageDelta, 1);
  assert.equal(cmp.languageDeltaLabel, '+1 Bahasa (Meningkat)');
  assert.equal(cmp.improvedCount, 3);
});

test('validateGraduationOutputInput validates required fields and buildGraduationOutputRecord captures snapshot', () => {
  const invalidYear = validateGraduationOutputInput({
    graduationYear: '26',
    coachingDuration: '2_TAHUN',
    exitQuranCategory: '30 Juz',
    exitHadithCategory: '50 Hadits',
  });
  assert.equal(invalidYear.ok, false);

  const invalidDuration = validateGraduationOutputInput({
    graduationYear: '2026',
    coachingDuration: '5_TAHUN',
    exitQuranCategory: '30 Juz',
    exitHadithCategory: '50 Hadits',
  });
  assert.equal(invalidDuration.ok, false);

  const valid = validateGraduationOutputInput({
    graduationYear: '2026',
    coachingDuration: '2_TAHUN',
    exitQuranCategory: '30 Juz',
    exitHadithCategory: '100 Hadits',
    exitForeignLanguages: ['Bahasa Arab', 'Bahasa Inggris'],
    exitSportsInterest: 'Panahan & Kaligrafi',
    achievementsSummary: 'Juara 1 MHQ 30 Juz',
    postGradPhone: '085241009999',
    postGradEmail: 'alumni@uinkendari.ac.id',
    reflectionNote: 'Alhamdulillah sangat bermanfaat.',
  });
  assert.equal(valid.ok, true);
  if (!valid.ok) return;

  const student = {
    id: 'stu_test_1',
    userId: 'usr_test_1',
    nim: '2024010001',
    fullName: 'Muhammad Al-Fatih',
    gender: 'PUTRA',
    facultyId: 'fac_ftik',
    studyProgramId: 'prodi_pai',
    cohort: '2024',
    phone: '085241001111',
    email: 'fatih@test.local',
    kipStatus: 'AKTIF_KIP',
    entryYear: '2024',
    coachingPeriod: '2024/2026',
    coachingStatus: 'AKTIF',
    dormitoryId: 'dorm_putra',
    floorId: 'fl_p1',
    roomId: 'rm_1',
    mentorId: 'usr_pengasuh_1',
    floorLeaderId: 'usr_mudabbir_1',
    coachingGroupId: 'grp_1',
    address: 'Kendari',
    emergencyContact: '0812',
    guardianContact: '0812',
    quranMemorizationCategory: '20 Juz',
    hadithMemorizationCategory: '25 Hadits',
    foreignLanguages: ['Bahasa Arab'],
    sportsInterest: 'Futsal',
    createdAt: '2024-08-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  } as Student;

  assert.equal(isAlumniStudent(student), false);

  const record = buildGraduationOutputRecord(
    student,
    valid.data,
    { dormitoryName: 'Ma’had Putra', floorName: 'Lantai 1 Putra', roomNumber: '101' },
    '2026-07-01T00:00:00.000Z'
  );
  assert.equal(record.entryQuranCategory, '20 Juz');
  assert.equal(record.exitQuranCategory, '30 Juz');
  assert.equal(record.quranDeltaLabel, '+10 Juz (Meningkat)');
  assert.equal(record.releasedRoomNumber, '101');
  assert.equal(isAlumniStudent({ coachingStatus: 'SELESAI', graduationOutput: record }), true);
});

test('buildStyledExcelWorkbook produces structured formatted workbook with KOP, freeze pane, autofilter and green improvement highlight', async () => {
  const wb = await buildStyledExcelWorkbook([
    {
      name: 'Database Alumni',
      title: 'DATABASE ALUMNI & OUTPUT PEMBINAAN',
      columns: [
        { header: 'No.', key: 'no', width: 6, align: 'center' },
        { header: 'Nama', key: 'nama', minWidth: 20 },
        { header: 'Peningkatan Al-Qur’an', key: 'qDelta', width: 22, align: 'center', highlightImprovement: true },
      ],
      rows: [
        { no: 1, nama: 'Aisyah Nur Rahmadani', qDelta: '+10 Juz (Meningkat)' },
        { no: 2, nama: 'Ahmad Fauzan', qDelta: 'Tetap (15 Juz)' },
      ],
      summaryRow: { no: '', nama: 'TOTAL: 2 Alumni', qDelta: '1 Meningkat' },
    },
  ]);

  const ws = wb.getWorksheet('Database Alumni');
  assert.ok(ws);
  assert.equal(ws.getCell(1, 1).value, 'UPT. MA’HAD AL-JAMI’AH — UNIVERSITAS ISLAM NEGERI KENDARI');
  assert.equal(ws.getCell(2, 1).value, 'DATABASE ALUMNI & OUTPUT PEMBINAAN');
  assert.equal(ws.getCell(5, 1).value, 'No.');
  assert.equal(ws.getCell(5, 3).value, 'Peningkatan Al-Qur’an');
  assert.equal(ws.views[0]?.state, 'frozen');
  assert.equal(ws.views[0]?.ySplit, 5);
  assert.ok(ws.autoFilter);

  // Positive improvement cell gets green fill (FFDCFCE7)
  const improvedCell = ws.getCell(6, 3);
  assert.equal((improvedCell.fill as { fgColor?: { argb?: string } })?.fgColor?.argb, 'FFDCFCE7');

  // Verify buffer serializes cleanly to valid XLSX bytes
  const buf = await wb.xlsx.writeBuffer();
  assert.ok(buf.byteLength > 2000);
});
