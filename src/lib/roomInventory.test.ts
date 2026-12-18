import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStyledExcelWorkbook } from './excelExport';
import {
  applyRoomInventory,
  buildInventorySheets,
  getRoomInventory,
  normalizeInventoryInput,
  parseInventorySummary,
  summarizeInventory,
} from './roomInventory';
import type { Dormitory, Floor, Room } from '../types/simahad';

function fixture() {
  const dormitories: Dormitory[] = [
    { id: 'dorm_putra', code: 'MP-01', name: 'Ma’had Putra', category: 'PUTRA', status: 'AKTIF', addressNote: '', imageUrl: '' },
    { id: 'dorm_putri', code: 'MP-02', name: 'Ma’had Putri', category: 'PUTRI', status: 'AKTIF', addressNote: '', imageUrl: '' },
  ];
  const floors = [
    { id: 'fl_a1', dormitoryId: 'dorm_putra', floorNumber: 1, name: 'Lantai 1 Putra' },
    { id: 'fl_b1', dormitoryId: 'dorm_putri', floorNumber: 1, name: 'Lantai 1 Putri' },
  ] as Floor[];
  const base = { capacity: 4, occupiedCount: 0, status: 'AKTIF' as const, inventorySummary: '4 Dipan, 4 Lemari, 2 Meja Belajar, 1 Kipas Angin' };
  const rooms: Room[] = [
    { id: 'r1', dormitoryId: 'dorm_putra', floorId: 'fl_a1', roomNumber: '2', ...base },
    { id: 'r2', dormitoryId: 'dorm_putra', floorId: 'fl_a1', roomNumber: '10', ...base },
    { id: 'r3', dormitoryId: 'dorm_putri', floorId: 'fl_b1', roomNumber: '1', ...base },
  ];
  return { dormitories, floors, rooms };
}

test('teks inventaris lama diubah menjadi daftar barang berkondisi Baik', () => {
  const items = parseInventorySummary('4 Dipan, 4 Lemari, 2 Meja Belajar, 1 Kipas Angin');
  assert.equal(items.length, 4);
  assert.deepEqual(items[2], { name: 'Meja Belajar', quantity: 2, condition: 'BAIK' });
  assert.ok(items.every((i) => i.condition === 'BAIK'));
  assert.deepEqual(parseInventorySummary(''), []);
  assert.equal(summarizeInventory(items), '4 Dipan, 4 Lemari, 2 Meja Belajar, 1 Kipas Angin');
});

test('validasi formulir inventaris menolak nama, jumlah, dan kondisi yang tidak valid', () => {
  assert.equal(normalizeInventoryInput('x').ok, false);
  assert.equal(normalizeInventoryInput([{ name: 'A', quantity: 1, condition: 'BAIK' }]).ok, false);
  assert.equal(normalizeInventoryInput([{ name: 'Lemari', quantity: 0, condition: 'BAIK' }]).ok, false);
  assert.equal(normalizeInventoryInput([{ name: 'Lemari', quantity: 1.5, condition: 'BAIK' }]).ok, false);
  assert.equal(normalizeInventoryInput([{ name: 'Lemari', quantity: 2, condition: 'HILANG' }]).ok, false);
  const ok = normalizeInventoryInput([{ name: ' Lemari <b> ', quantity: 3, condition: 'RUSAK_RINGAN', note: 'engsel lepas' }]);
  assert.ok(ok.ok);
  if (ok.ok) assert.deepEqual(ok.items[0], { name: 'Lemari b', quantity: 3, condition: 'RUSAK_RINGAN', note: 'engsel lepas' });
});

test('simpan inventaris satu kamar atau seluruh kamar satu lantai', () => {
  const data = fixture();
  const items = [
    { name: 'Lemari', quantity: 3, condition: 'BAIK' as const },
    { name: 'Lemari', quantity: 1, condition: 'RUSAK_RINGAN' as const },
  ];
  const single = applyRoomInventory(data, 'r1', items, false);
  assert.ok(single.ok);
  assert.deepEqual(getRoomInventory(data.rooms[0]), items);
  assert.equal(data.rooms[0].inventorySummary, '4 Lemari');
  assert.equal(data.rooms[1].inventoryItems, undefined);

  const floor = applyRoomInventory(data, 'r1', [{ name: 'Kasur', quantity: 4, condition: 'BAIK' }], true);
  assert.ok(floor.ok);
  if (floor.ok) assert.deepEqual(floor.updatedRoomIds.sort(), ['r1', 'r2']);
  assert.equal(data.rooms[2].inventoryItems, undefined, 'kamar lantai lain tidak ikut berubah');
  assert.equal(applyRoomInventory(data, 'tidak_ada', [], false).ok, false);
});

test('Excel inventaris berisi Rekap, Putra, Putri, dan Perlu Perbaikan', async () => {
  const data = fixture();
  applyRoomInventory(data, 'r2', [
    { name: 'Lemari', quantity: 3, condition: 'BAIK' },
    { name: 'Lemari', quantity: 1, condition: 'RUSAK_BERAT', note: 'pintu patah' },
  ], false);
  const sheets = buildInventorySheets(data, '19 Desember 2026');
  assert.deepEqual(sheets.map((s) => s.name), ['Rekap', 'Putra', 'Putri', 'Perlu Perbaikan']);

  const putraLemari = sheets[0].rows.find((r) => r.dorm === 'Ma’had Putra' && r.name === 'Lemari');
  assert.deepEqual([putraLemari?.baik, putraLemari?.berat, putraLemari?.total], [7, 1, 8]);

  // Kamar diurutkan secara angka: 2 sebelum 10.
  const putraRooms = sheets[1].rows.map((r) => r.room);
  assert.equal(putraRooms.indexOf('2') < putraRooms.indexOf('10'), true);

  assert.equal(sheets[3].rows.length, 1);
  assert.equal(sheets[3].rows[0].condition, 'Rusak Berat');
  assert.equal(sheets[3].rows[0].note, 'pintu patah');

  const wb = await buildStyledExcelWorkbook(sheets);
  assert.deepEqual(wb.worksheets.map((w) => w.name), ['Rekap', 'Putra', 'Putri', 'Perlu Perbaikan']);
});
