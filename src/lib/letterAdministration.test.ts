import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocatePermitNumber,
  allowedPermitActions,
  buildDefaultPermitNumbering,
  eligiblePermitReviewers,
  ensureLetterCollections,
  fillLetterTemplate,
  formatPermitNumber,
  getOfficialLetterType,
  isValidManualLetterNumber,
  OFFICIAL_LETTER_TYPES,
  requiresPermitLetter,
  signerTitleFor,
  validatePermitNumberFormat,
} from './letterAdministration';
import type { SimahadDataset, UserAccount } from '../types/simahad';

test('format nomor Surat Izin mengikuti penanda dan zona WITA', () => {
  const settings = buildDefaultPermitNumbering('2026-12-05T00:00:00Z');
  assert.equal(formatPermitNumber(settings, 7, '2026-12-05T00:00:00Z'), '007/IZN/MA-UINKDI/XII/2026');
  // 31 Des 20.00 UTC = 1 Jan 04.00 WITA → bulan I tahun 2027
  assert.equal(formatPermitNumber({ format: '{NOMOR}/{BULAN}/{TAHUN}', padding: 2 }, 3, '2026-12-31T20:00:00Z'), '03/01/2027');
});

test('validasi format nomor wajib memuat {NOMOR} sekali dan penanda dikenal', () => {
  assert.equal(validatePermitNumberFormat('{NOMOR}/IZN/{TAHUN}'), null);
  assert.match(validatePermitNumberFormat('IZN/{TAHUN}') ?? '', /\{NOMOR\}/);
  assert.match(validatePermitNumberFormat('{NOMOR}/{NOMOR}/X') ?? '', /tepat satu kali/);
  assert.match(validatePermitNumberFormat('{NOMOR}/{HARI}') ?? '', /tidak dikenal/);
});

test('alokasi nomor berurutan, melewati nomor terpakai, dan reset tahunan', () => {
  const settings = { ...buildDefaultPermitNumbering('2026-06-01T00:00:00Z'), nextNumber: 12 };
  const used = new Set(['012/IZN/MA-UINKDI/VI/2026']);
  const a = allocatePermitNumber(settings, '2026-06-02T00:00:00Z', used);
  assert.equal(a.number, '013/IZN/MA-UINKDI/VI/2026');
  assert.equal(settings.nextNumber, 14);
  const b = allocatePermitNumber(settings, '2027-01-03T00:00:00Z', new Set());
  assert.equal(b.sequence, 1);
  assert.equal(settings.currentYear, 2027);
  const noReset = { ...settings, resetYearly: false, nextNumber: 40, currentYear: 2027 };
  assert.equal(allocatePermitNumber(noReset, '2028-02-01T00:00:00Z', new Set()).sequence, 40);
});

test('izin > 24 jam atau menginap/pulang memerlukan Surat Izin', () => {
  assert.equal(requiresPermitLetter('Izin Keluar Asrama', '2026-12-05T01:00:00Z', '2026-12-05T08:00:00Z'), false);
  assert.equal(requiresPermitLetter('Izin Keluarga', '2026-12-05T01:00:00Z', '2026-12-06T03:00:00Z'), true);
  assert.equal(requiresPermitLetter('Izin Menginap di Luar Asrama', '2026-12-05T10:00:00Z', '2026-12-06T06:00:00Z'), true);
});

test('pilihan Pengasuh/Musyrif sesuai jenis kelamin dan aktif', () => {
  const users = [
    { id: 'a', role: 'PENGASUH', status: 'ACTIVE', gender: 'PUTRA' },
    { id: 'b', role: 'PENGASUH', status: 'ACTIVE', gender: 'PUTRI' },
    { id: 'c', role: 'PENGASUH', status: 'INACTIVE', gender: 'PUTRA' },
    { id: 'd', role: 'MUDABBIR', status: 'ACTIVE', gender: 'PUTRA' },
  ] as UserAccount[];
  assert.deepEqual(eligiblePermitReviewers(users, 'PUTRA').map((u) => u.id), ['a']);
  assert.deepEqual(eligiblePermitReviewers(users, 'PUTRI').map((u) => u.id), ['b']);
});

test('kewenangan alur Surat Izin: pengasuh tujuan, pimpinan, mudabbir', () => {
  const long = { status: 'MENUNGGU_VERIFIKASI', requiresLeaderApproval: true, reviewerId: 'usr_p1', dormitoryId: 'dorm_putra', floorId: 'fl1' } as const;
  const reviewer = { id: 'usr_p1', role: 'PENGASUH', scopeDormitoryId: 'dorm_putra' } as const;
  const otherPengasuh = { id: 'usr_p2', role: 'PENGASUH', scopeDormitoryId: 'dorm_putra' } as const;
  const mudir = { id: 'usr_m', role: 'PIMPINAN' } as const;
  const mudabbir = { id: 'usr_md', role: 'MUDABBIR', scopeFloorId: 'fl1' } as const;

  assert.deepEqual(allowedPermitActions(reviewer, long), ['DISETUJUI', 'DITOLAK', 'REKOMENDASI']);
  assert.deepEqual(allowedPermitActions(otherPengasuh, long), []);
  assert.deepEqual(allowedPermitActions(mudabbir, long), []);
  assert.deepEqual(allowedPermitActions(mudir, long), ['DISETUJUI', 'DITOLAK']);

  const recommended = { ...long, status: 'MENUNGGU_PERSETUJUAN' } as const;
  assert.deepEqual(allowedPermitActions(reviewer, recommended), []);
  assert.deepEqual(allowedPermitActions(mudir, recommended), ['DISETUJUI', 'DITOLAK']);

  const approved = { ...long, status: 'DISETUJUI' } as const;
  assert.deepEqual(allowedPermitActions(mudabbir, approved), ['SELESAI']);
  assert.deepEqual(allowedPermitActions({ ...mudabbir, scopeFloorId: 'fl9' }, approved), []);

  const short = { ...long, requiresLeaderApproval: false, reviewerId: undefined } as const;
  assert.deepEqual(allowedPermitActions(otherPengasuh, short), ['DISETUJUI', 'DITOLAK']);
  assert.deepEqual(allowedPermitActions({ ...otherPengasuh, scopeDormitoryId: 'dorm_putri' }, short), []);
  assert.deepEqual(allowedPermitActions(mudabbir, short), []);
});

test('katalog surat resmi: SP tampil ke mahasantri & semua pengurus, KIP tidak', () => {
  const sp1 = getOfficialLetterType('Surat Peringatan Pertama (SP-1)')!;
  assert.ok(sp1.requiresStudent && sp1.visibleToStudent && sp1.notifyAllStaff);
  const kip = getOfficialLetterType('Surat Permohonan Evaluasi dan Tindak Lanjut terhadap Mahasiswa Penerima KIP Kuliah')!;
  assert.equal(kip.visibleToStudent, false);
  assert.ok(kip.defaultRecipient?.to);
  assert.equal(new Set(OFFICIAL_LETTER_TYPES.map((t) => t.type)).size, OFFICIAL_LETTER_TYPES.length);
  assert.equal(fillLetterTemplate('{NAMA} ({NIM})', { fullName: 'Ali', nim: '123' }), 'Ali (123)');
});

test('nomor surat resmi manual dan jabatan penanda tangan', () => {
  assert.equal(isValidManualLetterNumber('B-12/Un.23/UPT.MA/PP.00.9/12/2026'), true);
  assert.equal(isValidManualLetterNumber('DRAFT-2026-001'), false);
  assert.equal(isValidManualLetterNumber('  '), false);
  assert.equal(signerTitleFor({ staffCategory: 'MUSYRIFAH', gender: 'PUTRI', roleLabel: 'x' }), 'Musyrifah Asrama Putri');
  assert.equal(signerTitleFor({ staffCategory: 'SEKRETARIS', gender: 'PUTRA', roleLabel: 'x' }), 'Sekretaris Ma’had Al-Jami’ah');
});

test('dataset lama tanpa pengaturan penomoran dinormalisasi', () => {
  const ds = {} as SimahadDataset;
  ensureLetterCollections(ds, '2026-12-05T00:00:00Z');
  assert.equal(ds.permitNumbering.nextNumber, 1);
  assert.equal(ds.permitNumbering.currentYear, 2026);
});
