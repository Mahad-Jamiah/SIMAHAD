import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildParentCoachingWaMessage,
  buildParentLetterWaPlan,
  buildParentWaRecipientsFromStudent,
  buildPermitWaMessage,
  buildWhatsappLink,
  lastPermitWaEvent,
  normalizeWhatsappNumber,
  permitWaRecipientIds,
} from './whatsapp.ts';
import type { LetterRecord, PermissionRequest } from '../types/simahad.ts';

const basePerm = {
  id: 'p1', code: 'IZN-1', userId: 'stu', studentId: 's1', studentName: 'Ahmad', nim: '123',
  type: 'Izin Menginap di Luar Asrama', reason: 'Acara keluarga', destination: 'Kolaka',
  startTime: '2026-12-05T01:00:00.000Z', endTime: '2026-12-07T01:00:00.000Z',
  reviewerId: 'pg1', history: [], status: 'MENUNGGU_VERIFIKASI',
} as unknown as PermissionRequest;
const ctx = { pimpinanIds: ['mudir', 'sekre'], dormPengasuhIds: ['pg1', 'pg2'] };

test('normalizeWhatsappNumber converts Indonesian formats', () => {
  assert.equal(normalizeWhatsappNumber('0812-3456-7890'), '6281234567890');
  assert.equal(normalizeWhatsappNumber('+62 812 3456 7890'), '6281234567890');
  assert.equal(normalizeWhatsappNumber('81234567890'), '6281234567890');
  assert.equal(normalizeWhatsappNumber('-'), null);
  assert.equal(normalizeWhatsappNumber(''), null);
  assert.equal(normalizeWhatsappNumber('0401-123'), null);
});

test('buildWhatsappLink encodes the message', () => {
  assert.equal(buildWhatsappLink('6281', 'a b&c'), 'https://wa.me/6281?text=a%20b%26c');
});

test('recipient matrix follows the agreed flow', () => {
  assert.deepEqual(permitWaRecipientIds(basePerm, 'DIAJUKAN', 'stu', ctx), [{ userId: 'pg1', kind: 'PENGASUH' }]);
  assert.deepEqual(permitWaRecipientIds({ ...basePerm, reviewerId: undefined }, 'DIAJUKAN', 'stu', ctx).map((r) => r.userId), ['pg1', 'pg2']);
  // Pengasuh decides → student only
  assert.deepEqual(permitWaRecipientIds(basePerm, 'DISETUJUI', 'pg1', ctx), [{ userId: 'stu', kind: 'MAHASANTRI' }]);
  // Recommendation → pimpinan only (student gets in-app only)
  assert.deepEqual(permitWaRecipientIds(basePerm, 'REKOMENDASI', 'pg1', ctx).map((r) => r.userId), ['mudir', 'sekre']);
  // Pimpinan decides → student + recommending pengasuh
  const rec = { ...basePerm, recommendation: { byId: 'pg1', byName: 'P', note: '', at: '' } };
  assert.deepEqual(permitWaRecipientIds(rec, 'DITOLAK', 'sekre', ctx).map((r) => r.userId), ['stu', 'pg1']);
});

test('lastPermitWaEvent maps the latest history step', () => {
  const perm = { ...basePerm, history: [{ decision: 'VERIFIKASI', actorId: 'pg1', actorName: 'P' }] } as unknown as PermissionRequest;
  assert.deepEqual(lastPermitWaEvent(perm), { event: 'REKOMENDASI', actorId: 'pg1', actorName: 'P' });
  const done = { ...basePerm, history: [{ decision: 'SELESAI', actorId: 'x', actorName: 'X' }] } as unknown as PermissionRequest;
  assert.equal(lastPermitWaEvent(done), null);
});

test('approval message includes the permit number and verification link', () => {
  const perm = {
    ...basePerm,
    history: [{ decision: 'DISETUJUI', actorId: 'mudir', actorName: 'Mudir', note: 'ok' }],
    permitLetter: { number: '001/IZN', verificationCode: 'ABC' },
  } as unknown as PermissionRequest;
  const msg = buildPermitWaMessage(perm, { event: 'DISETUJUI', actorName: 'Mudir' }, { userId: 'stu', name: 'Ahmad', roleLabel: 'Mahasantri', kind: 'MAHASANTRI', phone: '628' }, 'https://x.id');
  assert.match(msg, /DISETUJUI oleh Mudir/);
  assert.match(msg, /001\/IZN/);
  assert.match(msg, /https:\/\/x\.id\/verifikasi\/ABC/);
  assert.match(msg, /https:\/\/x\.id\/app\/persuratan\?tab=perizinan/);
});

test('parent coaching WA recipients and message formatting include Ayah and Ibu notes', () => {
  const recipients = buildParentWaRecipientsFromStudent({
    fatherName: 'H. Rahman',
    fatherPhone: '0812-3456-7890',
    motherName: 'Hj. Aminah',
    motherPhone: '+62 853 9876 5432',
  });
  assert.equal(recipients[0].phone, '6281234567890');
  assert.equal(recipients[1].phone, '6285398765432');

  const msg = buildParentCoachingWaMessage(
    {
      category: 'JURNAL',
      studentId: 'stu_1',
      studentName: 'Ahmad Fauzan',
      nim: '20250101001',
      actorName: 'Ust. Abdul Hakim',
      actorRoleLabel: 'Musyrif / Pengasuh',
      title: 'Pembinaan Tahsin Pekan 3',
      note: 'Bacaan mad dan makhraj semakin baik.',
      recommendation: 'Pertahankan murajaah ba’da Subuh.',
      dateLabel: '7 Des 2026',
      recipients,
    },
    recipients[0],
    'https://simahad.uinkendari.ac.id'
  );
  assert.match(msg, /Bapak H\. Rahman/);
  assert.match(msg, /Ahmad Fauzan/);
  assert.match(msg, /Pembinaan Tahsin Pekan 3/);
  assert.match(msg, /Bacaan mad dan makhraj semakin baik\./);
  assert.match(msg, /Pertahankan murajaah ba’da Subuh\./);
  assert.match(msg, /Ust\. Abdul Hakim \(Musyrif \/ Pengasuh\)/);
});

test('published coaching letter builds parent WA plan using Ayah/Ibu onboarding phone numbers and verification link', () => {
  const letter = {
    id: 'ltr_sp1',
    direction: 'KELUAR',
    letterNumber: 'B-099/Un.23/UPT.MA/PP.00.9/12/2026',
    type: 'Surat Peringatan Pertama (SP-1)',
    subject: 'Peringatan Pertama atas Pelanggaran Tata Tertib',
    requesterName: 'Ust. Abdul Karim',
    studentId: 'stu_001',
    studentName: 'Rizky Nugroho',
    studentNim: '2025010001',
    body: 'Saudara Rizky Nugroho diberikan Surat Peringatan Pertama (SP-1).',
    status: 'DITERBITKAN',
    signer: { userId: 'usr_pimpinan_1', name: 'Dr. H. Muh. Ikhsan, M.Ag.', title: 'Mudir Ma’had Al-Jami’ah' },
    verificationCode: 'VERIFY-SP1-2026',
    issuedAt: '2026-12-08T02:00:00.000Z',
    createdAt: '2026-12-08T01:00:00.000Z',
  } as LetterRecord;

  const plan = buildParentLetterWaPlan(letter, {
    id: 'stu_001',
    fullName: 'Rizky Nugroho',
    nim: '2025010001',
    fatherName: 'Budi Santoso',
    fatherPhone: '081271000001',
    motherName: 'Siti Rahma',
    motherPhone: '085381000001',
  });

  assert.equal(plan.category, 'SURAT_PEMBINAAN');
  assert.equal(plan.letterNumber, 'B-099/Un.23/UPT.MA/PP.00.9/12/2026');
  assert.equal(plan.recipients[0].phone, '6281271000001');
  assert.equal(plan.recipients[1].phone, '6285381000001');

  const msg = buildParentCoachingWaMessage(plan, plan.recipients[0], 'https://simahad.uinkendari.ac.id');
  assert.match(msg, /Bapak Budi Santoso/);
  assert.match(msg, /Surat Peringatan Pertama \(SP-1\)/);
  assert.match(msg, /B-099\/Un\.23\/UPT\.MA\/PP\.00\.9\/12\/2026/);
  assert.match(msg, /https:\/\/simahad\.uinkendari\.ac\.id\/verifikasi\/VERIFY-SP1-2026/);
  assert.match(msg, /Dr\. H\. Muh\. Ikhsan, M\.Ag\. \(Mudir Ma’had Al-Jami’ah\)/);
});

