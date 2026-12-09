import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENT_LEVEL_OPTIONS,
  buildDefaultFinalExamSubjects,
  buildTranscriptWaMessage,
  computeExamPredicate,
  evaluateStudentFinalExam,
  FINAL_EXAM_PASSING_SCORE,
  formatAchievementLevel,
  generateTranscriptDocumentNumber,
  getSubjectPassStatus,
  isMudirAccount,
  isTranscriptOutdated,
  parseExamScoreInput,
  parseImportedExamMatrix,
  validateAchievementEvidenceAttachment,
} from './finalExam';

test('computeExamPredicate matches exact official thresholds including < 0.5 as Mubtadi\'', () => {
  assert.equal(computeExamPredicate(null), '');
  assert.equal(computeExamPredicate(undefined), '');
  assert.equal(computeExamPredicate(100), 'Mumtaz');
  assert.equal(computeExamPredicate(94.5), 'Mumtaz');
  assert.equal(computeExamPredicate(94.49), 'Jayyid Jiddan');
  assert.equal(computeExamPredicate(89.5), 'Jayyid Jiddan');
  assert.equal(computeExamPredicate(89.49), 'Jayyid');
  assert.equal(computeExamPredicate(79.5), 'Jayyid');
  assert.equal(computeExamPredicate(79.49), 'Maqbul');
  assert.equal(computeExamPredicate(69.5), 'Maqbul');
  assert.equal(computeExamPredicate(69.49), 'Dhaif');
  assert.equal(computeExamPredicate(29.5), 'Dhaif');
  assert.equal(computeExamPredicate(29.49), "Mubtadi'");
  assert.equal(computeExamPredicate(0.5), "Mubtadi'");
  assert.equal(computeExamPredicate(0.2), "Mubtadi'");
  assert.equal(computeExamPredicate(0), "Mubtadi'");
});

test('getSubjectPassStatus and evaluateStudentFinalExam apply 69.5 passing threshold automatically', () => {
  assert.equal(FINAL_EXAM_PASSING_SCORE, 69.5);
  assert.equal(getSubjectPassStatus(69.5), 'LULUS');
  assert.equal(getSubjectPassStatus(69.49), 'TIDAK_LULUS');
  assert.equal(getSubjectPassStatus(null), 'BELUM_DINILAI');

  const subjects = buildDefaultFinalExamSubjects('2026-01-01T00:00:00.000Z');
  assert.equal(subjects.length, 5);
  assert.deepEqual(
    subjects.map((s) => s.name),
    ['Hadits', 'Fiqih', 'Tafsir', 'Moderasi Beragama', 'Baca dan Tulis Al-Qur’an (BTQ)']
  );

  const allPass = evaluateStudentFinalExam(subjects, {
    exam_hadits: 96,
    exam_fiqih: 95,
    exam_tafsir: 94.5,
    exam_moderasi: 95,
    exam_btq: 94.5,
  });
  assert.equal(allPass.averageScore, 95);
  assert.equal(allPass.predicate, 'Mumtaz');
  assert.equal(allPass.passedAll, true);
  assert.equal(allPass.passedCount, 5);
  assert.equal(allPass.failedCount, 0);

  const oneFail = evaluateStudentFinalExam(subjects, {
    exam_hadits: 80,
    exam_fiqih: 68,
    exam_tafsir: 82,
    exam_moderasi: 85,
    exam_btq: 80,
  });
  assert.equal(oneFail.averageScore, 79);
  assert.equal(oneFail.predicate, 'Maqbul');
  assert.equal(oneFail.passedAll, false);
  assert.equal(oneFail.passedCount, 4);
  assert.equal(oneFail.failedCount, 1);
  assert.equal(oneFail.subjectResults.exam_fiqih.status, 'TIDAK_LULUS');
  assert.equal(oneFail.subjectResults.exam_fiqih.label, 'Tidak Lulus');
});

test('parseImportedExamMatrix locates NIM header after KOP rows, parses comma decimals, and validates ranges', () => {
  const subjects = buildDefaultFinalExamSubjects('2026-01-01T00:00:00.000Z');
  const students = [
    { id: 'stu_001', nim: '2025010001', fullName: 'Rizky Nugroho' },
    { id: 'stu_002', nim: '2025010002', fullName: 'Hidayat Syahputra' },
  ];

  // Simulate styled Excel with KOP rows 1-4 and table header on row 5
  const matrix = [
    ['UPT. MA’HAD AL-JAMI’AH — UIN KENDARI'],
    ['FORMAT INPUT NILAI UJIAN AKHIR'],
    ['Metadata'],
    [],
    ['No.', 'NIM', 'Nama Lengkap', 'Hadits', 'Fiqih', 'Tafsir', 'Moderasi Beragama', 'Baca dan Tulis Al-Qur’an (BTQ)'],
    [1, '2025010001', 'Rizky Nugroho', '95,5', 94, 96, 95, '94,5'],
    [2, '2025010002', 'Hidayat Syahputra', 105, 80, 75, 70, 70], // 105 invalid
    [3, '9999999999', 'Tidak Terdaftar', 80, 80, 80, 80, 80], // NIM not found
  ];

  const parsed = parseImportedExamMatrix(matrix, students, subjects);
  assert.equal(parsed.headerRowIndex, 4);
  assert.equal(parsed.matchedSubjectIds.length, 5);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].studentId, 'stu_001');
  assert.equal(parsed.items[0].averageScore, 95);
  assert.equal(parsed.items[0].predicate, 'Mumtaz');
  assert.equal(parsed.errors.length, 2);

  assert.deepEqual(parseExamScoreInput('69,5'), { ok: true, value: 69.5 });
  assert.equal(parseExamScoreInput(-1).ok, false);
});

test('achievement helpers format levels including Lainnya without (Isi Manual) and validate safe evidence attachments', () => {
  const lainnyaOpt = ACHIEVEMENT_LEVEL_OPTIONS.find((o) => o.value === 'LAINNYA');
  assert.equal(lainnyaOpt?.label, 'Lainnya');
  assert.equal(formatAchievementLevel('KAB_KOTA'), 'Kab. / Kota');
  assert.equal(formatAchievementLevel('INTERNASIONAL'), 'Internasional');
  assert.equal(formatAchievementLevel('LAINNYA', 'Tingkat ASEAN'), 'Tingkat ASEAN');

  const okPdf = validateAchievementEvidenceAttachment({
    fileName: 'sertifikat.pdf',
    mimeType: 'application/pdf',
    dataUrl: 'data:application/pdf;base64,JVBERi0xLjQ=',
  });
  assert.equal(okPdf.ok, true);

  const badSvg = validateAchievementEvidenceAttachment({
    fileName: 'xss.svg',
    mimeType: 'image/svg+xml',
    dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
  });
  assert.equal(badSvg.ok, false);
});

test('Mudir transcript signing helpers enforce Mudir-only authority, sequential numbering, and WA message format', () => {
  assert.equal(isMudirAccount({ role: 'PIMPINAN', staffCategory: 'MUDIR', roleLabel: 'Mudir Ma’had' }), true);
  assert.equal(isMudirAccount({ role: 'PIMPINAN', staffCategory: 'SEKRETARIS', roleLabel: 'Sekretaris Ma’had' }), false);
  assert.equal(isMudirAccount({ role: 'SUPER_ADMIN', staffCategory: undefined, roleLabel: 'Super Admin' }), false);
  assert.equal(isMudirAccount({ role: 'MAHASANTRI', staffCategory: undefined, roleLabel: 'Mahasantri' }), false);

  const num1 = generateTranscriptDocumentNumber([], '2025/2026');
  assert.equal(num1, 'KHE-MH/2025-2026/0001');
  const num2 = generateTranscriptDocumentNumber([{ documentNumber: num1 }], '2025/2026');
  assert.equal(num2, 'KHE-MH/2025-2026/0002');

  assert.equal(
    isTranscriptOutdated(
      { status: 'DISAHKAN', signedAt: '2026-06-01T00:00:00.000Z', scoreUpdatedAt: '2026-06-01T00:00:00.000Z' },
      { updatedAt: '2026-06-02T00:00:00.000Z' }
    ),
    true
  );
  assert.equal(
    isTranscriptOutdated(
      { status: 'DISAHKAN', signedAt: '2026-06-02T00:00:00.000Z', scoreUpdatedAt: '2026-06-02T00:00:00.000Z' },
      { updatedAt: '2026-06-01T00:00:00.000Z' }
    ),
    false
  );

  const wa = buildTranscriptWaMessage({
    mudirName: 'Dr. H. Muh. Ikhsan, M.Ag.',
    studentName: 'Rizky Nugroho',
    nim: '2025010001',
    studyProgramName: 'Manajemen Pendidikan Islam',
    averageScore: 95.6,
    predicate: 'Mumtaz',
    institution: { unitName: 'UPT. Ma’had Al-Jami’ah' },
    appOrigin: 'https://simahad.uinkendari.ac.id',
  });
  assert.match(wa, /Dr\. H\. Muh\. Ikhsan/);
  assert.match(wa, /Rizky Nugroho/);
  assert.match(wa, /2025010001/);
  assert.match(wa, /95,6 \(Mumtaz\)/);
  assert.match(wa, /https:\/\/simahad\.uinkendari\.ac\.id\/app\/ujian-wisuda/);
});
