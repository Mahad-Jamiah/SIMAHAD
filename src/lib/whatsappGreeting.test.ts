import test from 'node:test';
import assert from 'node:assert/strict';
import { addressRecipient, honorificFor, secondPersonFor, waGreetingLine } from './whatsappGreeting';

test('pengurus disapa Ustadz/Ustadzah sesuai jenis kelamin', () => {
  for (const role of ['PENGASUH', 'PIMPINAN', 'ADMIN_OPERATOR', 'SUPER_ADMIN'] as const) {
    assert.equal(honorificFor({ role, gender: 'PUTRA' }), 'Ustadz');
    assert.equal(honorificFor({ role, gender: 'PUTRI' }), 'Ustadzah');
    assert.equal(honorificFor({ role, gender: null }), 'Ustadz/Ustadzah');
  }
  assert.equal(
    waGreetingLine({ name: 'Dr. H. Muh. Ikhsan, M.Ag.', role: 'PIMPINAN', gender: 'PUTRA' }, 'PENGASUH'),
    'Assalamu’alaikum Warahmatullahi Wabarakatuh, Ustadz Dr. H. Muh. Ikhsan, M.Ag.'
  );
});

test('sapaan yang sudah ada di nama akun tidak ditulis ganda', () => {
  assert.equal(addressRecipient({ name: 'Ust. Musyrif Contoh 1, M.Ag.', role: 'PENGASUH', gender: 'PUTRA' }), 'Ustadz Musyrif Contoh 1, M.Ag.');
  assert.equal(addressRecipient({ name: 'Ustadzah Siti Aminah', role: 'PENGASUH', gender: 'PUTRI' }), 'Ustadzah Siti Aminah');
  assert.equal(addressRecipient({ name: 'Kak Rizky', role: 'MUDABBIR', gender: 'PUTRA' }, 'MAHASANTRI'), 'Kak Rizky');
  assert.equal(addressRecipient({ name: 'Ustman Hakim', role: 'PENGASUH', gender: 'PUTRA' }), 'Ustadz Ustman Hakim');
});

test('Mudabbir disapa "Kak" hanya bila pengirimnya mahasantri', () => {
  assert.equal(addressRecipient({ name: 'Rizky', role: 'MUDABBIR', gender: 'PUTRA' }, 'MAHASANTRI'), 'Kak Rizky');
  assert.equal(addressRecipient({ name: 'Rizky', role: 'MUDABBIR', gender: 'PUTRA' }, 'PENGASUH'), 'Rizky');
  assert.equal(secondPersonFor({ role: 'MUDABBIR', gender: 'PUTRI' }, 'MAHASANTRI', 'Anda'), 'Kakak');
});

test('mahasantri dan alumni disapa dengan nama saja', () => {
  assert.equal(addressRecipient({ name: 'Fatimah Lestari', role: 'MAHASANTRI', gender: 'PUTRI' }, 'PENGASUH'), 'Fatimah Lestari');
  assert.equal(addressRecipient({ name: 'Ahmad', role: 'ALUMNI', gender: 'PUTRA' }, 'ADMIN_OPERATOR'), 'Ahmad');
  assert.equal(secondPersonFor({ role: 'MAHASANTRI', gender: 'PUTRA' }, 'PENGASUH', 'Anda'), 'Anda');
  assert.equal(secondPersonFor({ role: 'PENGASUH', gender: 'PUTRI' }, 'MAHASANTRI', 'Anda'), 'Ustadzah');
});
