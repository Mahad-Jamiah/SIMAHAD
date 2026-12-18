import type { ExcelColumnSpec, ExcelSheetSpec } from './excelExport';
import type { Room, RoomInventoryItem, RoomInventoryCondition, SimahadDataset } from '../types/simahad';

export const INVENTORY_CONDITIONS: RoomInventoryCondition[] = ['BAIK', 'RUSAK_RINGAN', 'RUSAK_BERAT'];

export const INVENTORY_CONDITION_LABEL: Record<RoomInventoryCondition, string> = {
  BAIK: 'Baik',
  RUSAK_RINGAN: 'Rusak Ringan',
  RUSAK_BERAT: 'Rusak Berat',
};

export const INVENTORY_MAX_ITEMS = 40;
export const INVENTORY_MAX_QUANTITY = 999;
export const INVENTORY_NAME_MAX_LENGTH = 60;
export const INVENTORY_NOTE_MAX_LENGTH = 120;

/** Usulan nama barang pada formulir inventaris (tetap boleh diisi bebas). */
export const INVENTORY_NAME_SUGGESTIONS = [
  'Dipan',
  'Kasur',
  'Bantal',
  'Lemari',
  'Meja Belajar',
  'Kursi',
  'Kipas Angin',
  'Lampu',
  'Gorden',
  'Rak Buku',
  'Tempat Sampah',
];

function cleanText(raw: unknown, max: number): string {
  return String(raw ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Mengubah teks lama seperti "4 Dipan, 4 Lemari, 2 Meja Belajar" menjadi daftar barang (kondisi Baik). */
export function parseInventorySummary(summary: string | null | undefined): RoomInventoryItem[] {
  const items: RoomInventoryItem[] = [];
  for (const part of String(summary ?? '').split(',')) {
    const text = part.trim();
    if (!text) continue;
    const match = /^(\d+)\s+(.+)$/.exec(text);
    const name = cleanText(match ? match[2] : text, INVENTORY_NAME_MAX_LENGTH);
    const quantity = match ? Math.min(INVENTORY_MAX_QUANTITY, Math.max(1, Number(match[1]))) : 1;
    if (name) items.push({ name, quantity, condition: 'BAIK' });
  }
  return items;
}

/** Daftar barang kamar: data terstruktur bila sudah ada, atau diturunkan dari teks lama. */
export function getRoomInventory(room: Pick<Room, 'inventoryItems' | 'inventorySummary'>): RoomInventoryItem[] {
  if (Array.isArray(room.inventoryItems)) return room.inventoryItems;
  return parseInventorySummary(room.inventorySummary);
}

/** Ringkasan teks (total per nama barang) agar kolom lama tetap selaras. */
export function summarizeInventory(items: RoomInventoryItem[]): string {
  const totals = new Map<string, number>();
  for (const item of items) {
    totals.set(item.name, (totals.get(item.name) ?? 0) + item.quantity);
  }
  return [...totals.entries()].map(([name, qty]) => `${qty} ${name}`).join(', ');
}

export function countDamagedItems(items: RoomInventoryItem[]): number {
  return items.filter((i) => i.condition !== 'BAIK').reduce((sum, i) => sum + i.quantity, 0);
}

export type InventoryValidation = { ok: true; items: RoomInventoryItem[] } | { ok: false; error: string };

/** Validasi masukan formulir inventaris dari klien. */
export function normalizeInventoryInput(raw: unknown): InventoryValidation {
  if (!Array.isArray(raw)) return { ok: false, error: 'Daftar barang tidak valid.' };
  if (raw.length > INVENTORY_MAX_ITEMS) {
    return { ok: false, error: `Maksimal ${INVENTORY_MAX_ITEMS} baris barang per kamar.` };
  }
  const items: RoomInventoryItem[] = [];
  for (let index = 0; index < raw.length; index += 1) {
    const row = (raw[index] ?? {}) as Record<string, unknown>;
    const name = cleanText(row.name, INVENTORY_NAME_MAX_LENGTH);
    const quantity = Number(row.quantity);
    const condition = String(row.condition ?? 'BAIK') as RoomInventoryCondition;
    const note = cleanText(row.note, INVENTORY_NOTE_MAX_LENGTH);
    if (name.length < 2) return { ok: false, error: `Nama barang pada baris ${index + 1} minimal 2 huruf.` };
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > INVENTORY_MAX_QUANTITY) {
      return { ok: false, error: `Jumlah "${name}" harus bilangan bulat 1–${INVENTORY_MAX_QUANTITY}.` };
    }
    if (!INVENTORY_CONDITIONS.includes(condition)) {
      return { ok: false, error: `Kondisi "${name}" tidak dikenal.` };
    }
    items.push(note ? { name, quantity, condition, note } : { name, quantity, condition });
  }
  return { ok: true, items };
}

export type InventoryApplyResult =
  | { ok: true; updatedRoomIds: string[]; summary: string }
  | { ok: false; error: string };

/**
 * Menyimpan inventaris satu kamar, atau (applyToFloor) menyalin daftar yang sama
 * ke seluruh kamar pada lantai tersebut.
 */
export function applyRoomInventory(
  dataset: Pick<SimahadDataset, 'rooms' | 'floors' | 'dormitories'>,
  roomId: string,
  items: RoomInventoryItem[],
  applyToFloor: boolean
): InventoryApplyResult {
  const room = dataset.rooms.find((r) => r.id === roomId);
  if (!room) return { ok: false, error: 'Kamar tidak ditemukan.' };
  const targets = applyToFloor ? dataset.rooms.filter((r) => r.floorId === room.floorId) : [room];
  const summaryText = summarizeInventory(items);
  for (const target of targets) {
    target.inventoryItems = items.map((i) => ({ ...i }));
    target.inventorySummary = summaryText;
  }
  const floorName = dataset.floors.find((f) => f.id === room.floorId)?.name ?? room.floorId;
  const dormName = dataset.dormitories.find((d) => d.id === room.dormitoryId)?.name ?? room.dormitoryId;
  const scope = applyToFloor ? `${targets.length} kamar di ${floorName}` : `Kamar ${room.roomNumber} (${floorName})`;
  return {
    ok: true,
    updatedRoomIds: targets.map((t) => t.id),
    summary: `Inventaris ${scope}, ${dormName} diperbarui: ${summaryText || 'kosong'}.`,
  };
}

function compareRoomNumber(a: string, b: string): number {
  return a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' });
}

/** Lembar Excel inventaris: Rekap, satu lembar per gedung, dan Perlu Perbaikan. */
export function buildInventorySheets(
  dataset: Pick<SimahadDataset, 'rooms' | 'floors' | 'dormitories'>,
  generatedLabel: string
): ExcelSheetSpec[] {
  const dorms = [...dataset.dormitories].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  const floorOrder = new Map(dataset.floors.map((f, idx) => [f.id, idx]));
  const floorName = (id: string) => dataset.floors.find((f) => f.id === id)?.name ?? '-';

  type Line = {
    dormId: string;
    dormName: string;
    floor: string;
    floorIdx: number;
    room: string;
    item: RoomInventoryItem;
  };
  const lines: Line[] = [];
  for (const room of dataset.rooms) {
    const dorm = dorms.find((d) => d.id === room.dormitoryId);
    for (const item of getRoomInventory(room)) {
      lines.push({
        dormId: room.dormitoryId,
        dormName: dorm?.name ?? room.dormitoryId,
        floor: floorName(room.floorId),
        floorIdx: floorOrder.get(room.floorId) ?? 0,
        room: room.roomNumber,
        item,
      });
    }
  }
  lines.sort(
    (a, b) =>
      a.dormName.localeCompare(b.dormName, 'id') ||
      a.floorIdx - b.floorIdx ||
      compareRoomNumber(a.room, b.room) ||
      a.item.name.localeCompare(b.item.name, 'id')
  );

  // Rekap per barang per gedung.
  type RecapRow = { dormName: string; name: string; baik: number; ringan: number; berat: number };
  const recap = new Map<string, RecapRow>();
  for (const line of lines) {
    const key = `${line.dormName}\u0000${line.item.name.toLowerCase()}`;
    const row = recap.get(key) ?? { dormName: line.dormName, name: line.item.name, baik: 0, ringan: 0, berat: 0 };
    if (line.item.condition === 'BAIK') row.baik += line.item.quantity;
    else if (line.item.condition === 'RUSAK_RINGAN') row.ringan += line.item.quantity;
    else row.berat += line.item.quantity;
    recap.set(key, row);
  }
  const recapRows = [...recap.values()].sort(
    (a, b) => a.dormName.localeCompare(b.dormName, 'id') || a.name.localeCompare(b.name, 'id')
  );
  const sum = (key: 'baik' | 'ringan' | 'berat') => recapRows.reduce((t, r) => t + r[key], 0);

  const recapSheet: ExcelSheetSpec = {
    name: 'Rekap',
    title: 'REKAP INVENTARIS KAMAR ASRAMA',
    subtitle: `Dicetak ${generatedLabel} · ${dataset.rooms.length} kamar`,
    columns: [
      { header: 'No.', key: 'no', width: 6, align: 'center' },
      { header: 'Gedung', key: 'dorm', minWidth: 18, maxWidth: 28 },
      { header: 'Nama Barang', key: 'name', minWidth: 20, maxWidth: 30 },
      { header: 'Baik', key: 'baik', width: 9, align: 'center' },
      { header: 'Rusak Ringan', key: 'ringan', width: 13, align: 'center' },
      { header: 'Rusak Berat', key: 'berat', width: 12, align: 'center' },
      { header: 'Jumlah', key: 'total', width: 10, align: 'center' },
    ],
    rows: recapRows.map((r, idx) => ({
      no: idx + 1,
      dorm: r.dormName,
      name: r.name,
      baik: r.baik,
      ringan: r.ringan,
      berat: r.berat,
      total: r.baik + r.ringan + r.berat,
    })),
    summaryRow: {
      no: '',
      dorm: 'TOTAL',
      name: '',
      baik: sum('baik'),
      ringan: sum('ringan'),
      berat: sum('berat'),
      total: sum('baik') + sum('ringan') + sum('berat'),
    },
  };

  const detailColumns: ExcelColumnSpec[] = [
    { header: 'No.', key: 'no', width: 6, align: 'center' },
    { header: 'Lantai', key: 'floor', minWidth: 14, maxWidth: 22 },
    { header: 'Kamar', key: 'room', width: 10, align: 'center' },
    { header: 'Nama Barang', key: 'name', minWidth: 18, maxWidth: 28 },
    { header: 'Jumlah', key: 'qty', width: 9, align: 'center' },
    { header: 'Kondisi', key: 'condition', width: 14, align: 'center' },
    { header: 'Catatan', key: 'note', minWidth: 18, maxWidth: 36 },
  ];
  const toDetailRow = (line: Line, idx: number) => ({
    no: idx + 1,
    floor: line.floor,
    room: line.room,
    name: line.item.name,
    qty: line.item.quantity,
    condition: INVENTORY_CONDITION_LABEL[line.item.condition],
    note: line.item.note || '-',
  });

  const dormSheets: ExcelSheetSpec[] = dorms.map((dorm) => {
    const dormLines = lines.filter((l) => l.dormId === dorm.id);
    const shortName = dorm.category === 'PUTRI' ? 'Putri' : dorm.category === 'PUTRA' ? 'Putra' : dorm.name;
    return {
      name: shortName,
      title: `INVENTARIS KAMAR — ${dorm.name.toUpperCase()}`,
      subtitle: `Dicetak ${generatedLabel} · ${dataset.rooms.filter((r) => r.dormitoryId === dorm.id).length} kamar`,
      columns: detailColumns,
      rows: dormLines.map(toDetailRow),
    };
  });

  const damaged = lines.filter((l) => l.item.condition !== 'BAIK');
  const repairSheet: ExcelSheetSpec = {
    name: 'Perlu Perbaikan',
    title: 'BARANG INVENTARIS YANG PERLU PERBAIKAN',
    subtitle: damaged.length
      ? `Dicetak ${generatedLabel} · ${damaged.length} baris barang rusak`
      : `Dicetak ${generatedLabel} · Tidak ada barang yang tercatat rusak`,
    columns: [
      { header: 'No.', key: 'no', width: 6, align: 'center' },
      { header: 'Gedung', key: 'dorm', minWidth: 16, maxWidth: 26 },
      ...detailColumns.slice(1),
    ],
    rows: damaged.map((line, idx) => ({ ...toDetailRow(line, idx), dorm: line.dormName })),
  };

  return [recapSheet, ...dormSheets, repairSheet];
}
