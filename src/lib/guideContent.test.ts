import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_DEVELOPERS,
  ROLE_GUIDES,
  countTotalGuideSteps,
  filterRoleGuideSteps,
  getDefaultRoleGuideId,
  buildPersonalGuide,
  getPublicRoleGuides,
} from './guideContent';

test('public landing guide menu stops at Pimpinan (no Admin & Super Admin guide)', () => {
  assert.deepEqual(
    getPublicRoleGuides().map((g) => g.id),
    ['UMUM', 'MAHASANTRI', 'MUDABBIR', 'PENGASUH', 'PIMPINAN']
  );
});

test('in-account guide shows only the Umum category plus the user own role guide', () => {
  const titlesOf = (role: Parameters<typeof buildPersonalGuide>[0]) =>
    buildPersonalGuide(role).categories.map((c) => c.id);

  assert.deepEqual(titlesOf('MAHASANTRI'), ['UMUM', 'MAHASANTRI']);
  assert.deepEqual(titlesOf('MUDABBIR'), ['UMUM', 'MUDABBIR']);
  assert.deepEqual(titlesOf('PENGASUH'), ['UMUM', 'PENGASUH']);
  assert.deepEqual(titlesOf('PIMPINAN'), ['UMUM', 'PIMPINAN']);
  assert.deepEqual(titlesOf('ADMIN_OPERATOR'), ['UMUM', 'ADMIN']);
  assert.deepEqual(titlesOf('SUPER_ADMIN'), ['UMUM', 'ADMIN']);
  assert.deepEqual(titlesOf('ALUMNI'), ['UMUM']);

  // Kategori Umum: hanya ubah sandi, navigasi, verifikasi surat (tanpa login/pendaftaran/beranda)
  const umum = buildPersonalGuide('MAHASANTRI').categories[0];
  assert.equal(umum.steps.length, 3);
  assert.deepEqual(umum.steps.map((s) => s.number), ['01.', '02.', '03.']);
  assert.ok(umum.steps.every((s) => !/Pendaftaran Akun Baru|Beranda Publik|Masuk ke Portal/.test(s.title)));
});

test('Admin Operator does not see Super Admin-only steps; Super Admin sees all Admin steps', () => {
  const adminGroup = ROLE_GUIDES.find((g) => g.id === 'ADMIN')!;
  const superOnly = adminGroup.steps.filter((s) => s.superAdminOnly).map((s) => s.title);
  assert.ok(superOnly.length >= 3);

  const opSteps = buildPersonalGuide('ADMIN_OPERATOR').categories[1].steps;
  const saSteps = buildPersonalGuide('SUPER_ADMIN').categories[1].steps;
  assert.equal(saSteps.length, adminGroup.steps.length);
  assert.equal(opSteps.length, adminGroup.steps.length - superOnly.length);
  assert.ok(opSteps.every((s) => !superOnly.includes(s.title)));
  assert.ok(saSteps.some((s) => s.title.startsWith('Mode Pemeliharaan')));
});

test('ROLE_GUIDES covers all 6 distinct role groups with sequential numbering and complete content', () => {
  const ids = ROLE_GUIDES.map((g) => g.id);
  assert.deepEqual(ids, ['UMUM', 'MAHASANTRI', 'MUDABBIR', 'PENGASUH', 'PIMPINAN', 'ADMIN']);

  for (const group of ROLE_GUIDES) {
    assert.ok(group.label.length > 0, `${group.id} label must not be empty`);
    assert.ok(group.steps.length >= 5, `${group.id} should have at least 5 detailed steps`);

    group.steps.forEach((step, idx) => {
      const expectedNumber = `${String(idx + 1).padStart(2, '0')}.`;
      assert.equal(step.number, expectedNumber, `${group.id} step ${idx} numbering mismatch`);
      assert.ok(step.title.trim().length > 0);
      assert.ok(step.menuPath.trim().length > 0);
      assert.ok(step.summary.trim().length > 0);
      assert.ok(step.details.length >= 3, `${group.id} ${step.number} should have detailed instructions`);
    });
  }

  assert.equal(countTotalGuideSteps(ROLE_GUIDES), ROLE_GUIDES.reduce((a, g) => a + g.steps.length, 0));
  assert.equal(APP_DEVELOPERS.length, 3);
});

test('ROLE_GUIDES documents all critical SIMAHAD features including newly added modules', () => {
  const allText = ROLE_GUIDES.flatMap((g) =>
    g.steps.flatMap((s) => [s.title, s.menuPath, s.summary, ...s.details, s.note ?? ''])
  )
    .join('\n')
    .toLowerCase();

  const requiredKeywords = [
    'qr code',
    'manual terbatas',
    'koreksi presensi',
    'lengkapi profil',
    'verifikasi dokumen',
    'tahfidz',
    'halaqah',
    'program bahasa',
    'kartu hasil evaluasi akhir',
    'wisuda',
    'database & alumni',
    'tanda tangan digital',
    'whatsapp',
    'master tata tertib',
    'mutasi kamar',
    'foto bukti kerusakan',
    'riwayat presensi per rentang tanggal',
    'cloud firestore',
    'google drive',
    'kunci proteksi',
    'audit log',
  ];

  for (const kw of requiredKeywords) {
    assert.ok(allText.includes(kw), `Expected guide content to include "${kw}"`);
  }
});

test('filterRoleGuideSteps finds multi-word matches across roles and handles empty or missing queries', () => {
  assert.deepEqual(filterRoleGuideSteps(ROLE_GUIDES, ''), []);
  assert.deepEqual(filterRoleGuideSteps(ROLE_GUIDES, '   '), []);

  const driveMatches = filterRoleGuideSteps(ROLE_GUIDES, 'Google Drive');
  assert.ok(driveMatches.length >= 1);
  assert.equal(driveMatches[0].groupId, 'ADMIN');

  const qrManualMatches = filterRoleGuideSteps(ROLE_GUIDES, 'manual terbatas');
  assert.ok(qrManualMatches.length >= 2);

  const noMatches = filterRoleGuideSteps(ROLE_GUIDES, 'kata_tidak_ada_di_panduan_xyz');
  assert.equal(noMatches.length, 0);
});

test('getDefaultRoleGuideId maps every SystemRole to its matching guide tab', () => {
  assert.equal(getDefaultRoleGuideId('MAHASANTRI'), 'MAHASANTRI');
  assert.equal(getDefaultRoleGuideId('MUDABBIR'), 'MUDABBIR');
  assert.equal(getDefaultRoleGuideId('PENGASUH'), 'PENGASUH');
  assert.equal(getDefaultRoleGuideId('PIMPINAN'), 'PIMPINAN');
  assert.equal(getDefaultRoleGuideId('ADMIN_OPERATOR'), 'ADMIN');
  assert.equal(getDefaultRoleGuideId('SUPER_ADMIN'), 'ADMIN');
  assert.equal(getDefaultRoleGuideId(null), 'UMUM');
  assert.equal(getDefaultRoleGuideId(undefined), 'UMUM');
});
