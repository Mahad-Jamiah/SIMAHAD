import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFloorRoomEdit } from './roomCatalogEdit.ts';
import { buildOfficialFloors, buildOfficialRooms } from './mahadDormitoryCatalog.ts';
import type { SimahadDataset, Student } from '../types/simahad';

type DormData = Pick<SimahadDataset, 'floors' | 'rooms' | 'students'> & { roomCatalogCustomized?: boolean };

function makeData(occupiedRoomIds: string[] = []): DormData {
  return {
    floors: buildOfficialFloors(),
    rooms: buildOfficialRooms(),
    students: occupiedRoomIds.map((roomId, i) => ({ id: `stu_${i}`, roomId }) as unknown as Student),
  };
}

let seq = 0;
const newId = (dorm: string) => `room_${dorm === 'dorm_putri' ? 'putri' : 'putra'}_ctest${++seq}`;

function floorRows(data: DormData, floorId: string) {
  return data.rooms.filter((r) => r.floorId === floorId).map((r) => ({ id: r.id, roomNumber: r.roomNumber }));
}

test('renaming a room keeps its id so occupants stay linked', () => {
  const data = makeData(['room_putra_1']);
  const rows = floorRows(data, 'floor_putra_1');
  rows[0].roomNumber = '101';
  const res = applyFloorRoomEdit(data, 'floor_putra_1', rows, newId);
  assert.equal(res.ok, true);
  const room = data.rooms.find((r) => r.id === 'room_putra_1');
  assert.equal(room?.roomNumber, '101');
  assert.equal(data.roomCatalogCustomized, true);
  assert.equal(data.rooms.length, 88);
});

test('adds new rooms and removes empty rooms on the floor only', () => {
  const data = makeData();
  const rows = floorRows(data, 'floor_putri_2').filter((r) => r.roomNumber !== '213');
  rows.push({ id: null as unknown as string, roomNumber: '214' });
  const res = applyFloorRoomEdit(data, 'floor_putri_2', rows, newId);
  assert.ok(res.ok);
  if (res.ok) {
    assert.equal(res.added, 1);
    assert.equal(res.removed, 1);
  }
  const floorNumbers = data.rooms.filter((r) => r.floorId === 'floor_putri_2').map((r) => r.roomNumber);
  assert.ok(floorNumbers.includes('214'));
  assert.ok(!floorNumbers.includes('213'));
  const added = data.rooms.find((r) => r.roomNumber === '214')!;
  assert.equal(added.dormitoryId, 'dorm_putri');
  assert.equal(added.capacity, 4);
  // Other floors untouched and in original order
  assert.deepEqual(
    data.rooms.filter((r) => r.floorId === 'floor_putri_3').map((r) => r.roomNumber),
    buildOfficialRooms().filter((r) => r.floorId === 'floor_putri_3').map((r) => r.roomNumber)
  );
});

test('saved rooms are ordered from small to large regardless of input order', () => {
  const data = makeData();
  const rows = floorRows(data, 'floor_putra_1');
  rows.push({ id: null as unknown as string, roomNumber: '0' });
  rows.push({ id: null as unknown as string, roomNumber: '12B' });
  rows[11].roomNumber = '2A'; // kamar 12 diganti 2A
  const res = applyFloorRoomEdit(data, 'floor_putra_1', rows, newId);
  assert.equal(res.ok, true);
  assert.deepEqual(
    data.rooms.filter((r) => r.floorId === 'floor_putra_1').map((r) => r.roomNumber),
    ['0', '1', '2', '2A', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12B', '13']
  );
  // Lantai 1 tetap berada sebelum Lantai 2 dalam daftar kamar
  assert.equal(data.rooms[0].floorId, 'floor_putra_1');
  assert.equal(data.rooms[15].floorId, 'floor_putra_2');
});

test('refuses to remove an occupied room', () => {
  const data = makeData(['room_putra_2']);
  const before = JSON.stringify(data.rooms);
  const rows = floorRows(data, 'floor_putra_1').filter((r) => r.id !== 'room_putra_2');
  const res = applyFloorRoomEdit(data, 'floor_putra_1', rows, newId);
  assert.equal(res.ok, false);
  assert.equal(JSON.stringify(data.rooms), before);
  assert.equal(data.roomCatalogCustomized, undefined);
});

test('refuses duplicate numbers within the floor and across floors of the same building', () => {
  const data = makeData();
  const dupInFloor = floorRows(data, 'floor_putra_1');
  dupInFloor[1].roomNumber = dupInFloor[0].roomNumber;
  assert.equal(applyFloorRoomEdit(data, 'floor_putra_1', dupInFloor, newId).ok, false);

  const dupOtherFloor = floorRows(data, 'floor_putra_1');
  dupOtherFloor[0].roomNumber = '14'; // dipakai di Lantai 2 Putra
  const res = applyFloorRoomEdit(data, 'floor_putra_1', dupOtherFloor, newId);
  assert.equal(res.ok, false);
  if (!res.ok) assert.match(res.error, /Lantai 2 Putra/);

  // Nomor yang sama di gedung lain (Putri) boleh dipakai
  const okOtherBuilding = floorRows(data, 'floor_putri_1');
  okOtherBuilding[0].roomNumber = '1';
  assert.equal(applyFloorRoomEdit(data, 'floor_putri_1', okOtherBuilding, newId).ok, true);
});

test('rejects empty, invalid, or foreign room entries', () => {
  const data = makeData();
  assert.equal(applyFloorRoomEdit(data, 'floor_putra_1', [], newId).ok, false);
  assert.equal(applyFloorRoomEdit(data, 'floor_putra_1', [{ id: null, roomNumber: '  ' }], newId).ok, false);
  assert.equal(applyFloorRoomEdit(data, 'floor_putra_1', [{ id: null, roomNumber: '<b>1</b>' }], newId).ok, false);
  assert.equal(applyFloorRoomEdit(data, 'floor_putra_1', [{ id: 'room_putri_103', roomNumber: '1' }], newId).ok, false);
  assert.equal(applyFloorRoomEdit(data, 'floor_tidak_ada', [{ id: null, roomNumber: '1' }], newId).ok, false);
});
