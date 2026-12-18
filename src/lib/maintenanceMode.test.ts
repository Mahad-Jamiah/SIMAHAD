import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pickNewerMaintenance,
  DEFAULT_MAINTENANCE_MESSAGE,
  MAINTENANCE_ERROR_CODE,
  MAINTENANCE_MESSAGE_MAX_LENGTH,
  buildMaintenanceErrorBody,
  buildMaintenanceState,
  canAccessDuringMaintenance,
  isBlockedByMaintenance,
  isMaintenanceActive,
  normalizeMaintenanceMessage,
  toPublicMaintenanceInfo,
} from './maintenanceMode.ts';

const NOW = '2026-12-18T14:00:00.000Z';

test('only Super Admin may access during maintenance', () => {
  assert.equal(canAccessDuringMaintenance('SUPER_ADMIN'), true);
  for (const role of ['ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI', 'ALUMNI'] as const) {
    assert.equal(canAccessDuringMaintenance(role), false, role);
  }
  assert.equal(canAccessDuringMaintenance(null), false);
});

test('blocking applies only while maintenance is active', () => {
  const off = { maintenance: buildMaintenanceState(false, '', 'Super Admin', NOW) };
  const on = { maintenance: buildMaintenanceState(true, 'Pembaruan malam ini', 'Super Admin', NOW) };
  assert.equal(isMaintenanceActive({}), false);
  assert.equal(isMaintenanceActive(null), false);
  assert.equal(isMaintenanceActive(off), false);
  assert.equal(isMaintenanceActive(on), true);
  assert.equal(isBlockedByMaintenance(off, 'MAHASANTRI'), false);
  assert.equal(isBlockedByMaintenance(on, 'MAHASANTRI'), true);
  assert.equal(isBlockedByMaintenance(on, 'ADMIN_OPERATOR'), true);
  assert.equal(isBlockedByMaintenance(on, 'SUPER_ADMIN'), false);
});

test('message is trimmed, collapsed, capped and defaulted', () => {
  assert.equal(normalizeMaintenanceMessage('   '), DEFAULT_MAINTENANCE_MESSAGE);
  assert.equal(normalizeMaintenanceMessage(undefined), DEFAULT_MAINTENANCE_MESSAGE);
  assert.equal(normalizeMaintenanceMessage('  Kembali\n pukul   22.00 '), 'Kembali pukul 22.00');
  assert.equal(normalizeMaintenanceMessage('x'.repeat(500)).length, MAINTENANCE_MESSAGE_MAX_LENGTH);
});

test('public info hides who started maintenance and is null when inactive', () => {
  const on = buildMaintenanceState(true, 'Pembaruan', 'Nama Super Admin', NOW);
  assert.deepEqual(toPublicMaintenanceInfo(on), { active: true, message: 'Pembaruan', startedAt: NOW });
  assert.equal(toPublicMaintenanceInfo(buildMaintenanceState(false, 'x', 'y', NOW)), null);
  assert.equal(toPublicMaintenanceInfo(undefined), null);

  const body = buildMaintenanceErrorBody(on);
  assert.equal(body.code, MAINTENANCE_ERROR_CODE);
  assert.match(body.error, /Pembaruan/);
  assert.equal(JSON.stringify(body).includes('Nama Super Admin'), false);
});

test('status pemeliharaan dari salinan server lain dipakai bila lebih baru', () => {
  const off = { active: false, message: 'x', startedAt: '2026-12-19T01:00:00.000Z', startedBy: 'A' };
  const on = { active: true, message: 'Sedang diperbarui', startedAt: '2026-12-19T02:00:00.000Z', startedBy: 'Super Admin' };
  assert.deepEqual(pickNewerMaintenance(off, on), on);
  assert.deepEqual(pickNewerMaintenance(null, on), on);
  assert.equal(pickNewerMaintenance(on, off), null);
  assert.equal(pickNewerMaintenance(on, on), null);
  assert.equal(pickNewerMaintenance(on, null), null);
  assert.equal(pickNewerMaintenance(off, { ...on, startedAt: 'bukan tanggal' }), null);
});
