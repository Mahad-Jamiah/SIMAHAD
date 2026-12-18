import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyDataset } from './demoSeed.ts';
import { normalizePersistedPayload, type PersistedStorePayload } from './store.ts';
import { applyFloorRoomEdit } from '../src/lib/roomCatalogEdit.ts';

function reload(dataset: PersistedStorePayload['dataset']) {
  const payload = JSON.parse(
    JSON.stringify({
      version: 1,
      savedAt: new Date().toISOString(),
      dataset,
      adminPasscodeRecord: null,
      userPasswordRecords: {},
      pendingRegistrationPasswords: {},
    })
  );
  return normalizePersistedPayload(payload)!.dataset;
}

test('edited room catalog survives a server reload instead of reverting to the built-in catalog', () => {
  const dataset = createEmptyDataset();
  const rows = dataset.rooms
    .filter((r) => r.floorId === 'floor_putra_1')
    .filter((r) => r.roomNumber !== '13')
    .map((r) => ({ id: r.id as string | null, roomNumber: r.roomNumber === '1' ? '1A' : r.roomNumber }));
  rows.push({ id: null, roomNumber: '13B' });
  const res = applyFloorRoomEdit(dataset, 'floor_putra_1', rows, () => 'room_putra_ctest');
  assert.equal(res.ok, true);

  const reloaded = reload(dataset);
  const numbers = reloaded.rooms.filter((r) => r.floorId === 'floor_putra_1').map((r) => r.roomNumber);
  assert.ok(numbers.includes('1A'));
  assert.ok(numbers.includes('13B'));
  assert.ok(!numbers.includes('1'));
  assert.ok(!numbers.includes('13'));
  assert.equal(reloaded.rooms.length, 88);
});

test('unedited datasets keep the built-in catalog alignment', () => {
  const dataset = createEmptyDataset();
  dataset.rooms = dataset.rooms.filter((r) => r.id !== 'room_putra_5');
  const reloaded = reload(dataset);
  assert.ok(reloaded.rooms.some((r) => r.id === 'room_putra_5'));
});
