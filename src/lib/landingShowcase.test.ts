import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicDormitoryShowcase,
  computeAutomaticAcademicTerm,
  filterPublicDormitories,
  getDefaultPublicDormitoryShowcase,
  resolveLandingDormImage,
  resolveLandingHeroImage,
} from './landingShowcase.ts';
import {
  buildOfficialDormitories,
  buildOfficialFloors,
  buildOfficialRooms,
  DEFAULT_DORM_PUTRA_IMAGE_URL,
  DEFAULT_DORM_PUTRI_IMAGE_URL,
  DEFAULT_HERO_BANNER_URL,
} from './mahadDormitoryCatalog.ts';

test('resolveLandingHeroImage prioritizes custom admin uploaded data URL over editorial fallback', () => {
  const custom = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const resCustom = resolveLandingHeroImage(custom, '/new-hero.jpg');
  assert.equal(resCustom.src, custom);
  assert.equal(resCustom.isCustomAdminPhoto, true);

  const resNull = resolveLandingHeroImage(null, '/new-hero.jpg');
  assert.equal(resNull.src, '/new-hero.jpg');
  assert.equal(resNull.isCustomAdminPhoto, false);

  const resStock = resolveLandingHeroImage(DEFAULT_HERO_BANNER_URL, '/new-hero.jpg');
  assert.equal(resStock.src, '/new-hero.jpg');
  assert.equal(resStock.isCustomAdminPhoto, false);
});

test('resolveLandingDormImage prioritizes custom admin dorm photo and upgrades legacy stock URLs', () => {
  const customPhoto = 'data:image/png;base64,iVBORw0KGgo=';
  const customRes = resolveLandingDormImage('PUTRA', customPhoto, '/new-putra.jpg', '/new-putri.jpg');
  assert.equal(customRes.src, customPhoto);
  assert.equal(customRes.isCustomAdminPhoto, true);

  const stockPutra = resolveLandingDormImage('PUTRA', DEFAULT_DORM_PUTRA_IMAGE_URL, '/new-putra.jpg', '/new-putri.jpg');
  assert.equal(stockPutra.src, '/new-putra.jpg');
  assert.equal(stockPutra.isCustomAdminPhoto, false);

  const stockPutri = resolveLandingDormImage('PUTRI', DEFAULT_DORM_PUTRI_IMAGE_URL, '/new-putra.jpg', '/new-putri.jpg');
  assert.equal(stockPutri.src, '/new-putri.jpg');
  assert.equal(stockPutri.isCustomAdminPhoto, false);

  const legacyPath = resolveLandingDormImage(
    'PUTRI',
    '/assets/images/dorm_putri_exterior_1796254994268.jpg',
    '/new-putra.jpg',
    '/new-putri.jpg'
  );
  assert.equal(legacyPath.src, '/new-putri.jpg');
  assert.equal(legacyPath.isCustomAdminPhoto, false);
});

test('buildPublicDormitoryShowcase computes official Ma’had Putra (3 floors, 43 rooms) & Putri (4 floors, 45 rooms) without PII', () => {
  const dorms = buildOfficialDormitories();
  const floors = buildOfficialFloors();
  const rooms = buildOfficialRooms(4);

  const showcase = buildPublicDormitoryShowcase(dorms, floors, rooms);
  assert.equal(showcase.length, 2);

  assert.equal(showcase[0].category, 'PUTRA');
  assert.equal(showcase[0].floorCount, 3);
  assert.equal(showcase[0].roomCount, 43);
  assert.equal(showcase[0].capacityPerRoom, 4);
  assert.equal(showcase[0].totalCapacity, 172);
  assert.equal('occupiedCount' in showcase[0], false);

  assert.equal(showcase[1].category, 'PUTRI');
  assert.equal(showcase[1].floorCount, 4);
  assert.equal(showcase[1].roomCount, 45);
  assert.equal(showcase[1].capacityPerRoom, 4);
  assert.equal(showcase[1].totalCapacity, 180);
});

test('filterPublicDormitories filters cleanly by ALL, PUTRA, and PUTRI', () => {
  const defaults = getDefaultPublicDormitoryShowcase();
  assert.equal(filterPublicDormitories(defaults, 'ALL').length, 2);
  const putra = filterPublicDormitories(defaults, 'PUTRA');
  assert.equal(putra.length, 1);
  assert.equal(putra[0].category, 'PUTRA');

  const putri = filterPublicDormitories(defaults, 'PUTRI');
  assert.equal(putri.length, 1);
  assert.equal(putri[0].category, 'PUTRI');
});

test('computeAutomaticAcademicTerm tracks Indonesian university Ganjil (Aug-Jan) and Genap (Feb-Jul) terms', () => {
  const aug2026 = computeAutomaticAcademicTerm(new Date(2026, 7, 15));
  assert.equal(aug2026.coachingYear, '2026/2027');
  assert.equal(aug2026.semester, 'Ganjil');
  assert.equal(aug2026.periodLabel, 'Semester Ganjil 2026/2027');

  const dec2026 = computeAutomaticAcademicTerm(new Date(2026, 11, 10));
  assert.equal(dec2026.coachingYear, '2026/2027');
  assert.equal(dec2026.semester, 'Ganjil');
  assert.equal(dec2026.periodLabel, 'Semester Ganjil 2026/2027');

  const jan2027 = computeAutomaticAcademicTerm(new Date(2027, 0, 20));
  assert.equal(jan2027.coachingYear, '2026/2027');
  assert.equal(jan2027.semester, 'Ganjil');
  assert.equal(jan2027.periodLabel, 'Semester Ganjil 2026/2027');

  const feb2027 = computeAutomaticAcademicTerm(new Date(2027, 1, 5));
  assert.equal(feb2027.coachingYear, '2026/2027');
  assert.equal(feb2027.semester, 'Genap');
  assert.equal(feb2027.periodLabel, 'Semester Genap 2026/2027');

  const jul2027 = computeAutomaticAcademicTerm(new Date(2027, 6, 30));
  assert.equal(jul2027.coachingYear, '2026/2027');
  assert.equal(jul2027.semester, 'Genap');
  assert.equal(jul2027.periodLabel, 'Semester Genap 2026/2027');
});

