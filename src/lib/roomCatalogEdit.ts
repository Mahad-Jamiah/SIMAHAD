/**
 * Edit sebaran nomor kamar per lantai (hanya Admin/Super Admin).
 *
 * Satu kali simpan mengganti daftar kamar satu lantai sekaligus:
 *  - kamar lama yang dikirim dengan id-nya → nomornya diperbarui (id tetap, sehingga
 *    penghuni, riwayat mutasi, dan laporan fasilitas tetap terhubung);
 *  - baris tanpa id → kamar baru;
 *  - kamar lama yang tidak dikirim → dihapus, hanya bila kamar itu kosong.
 */
import type { Room, SimahadDataset } from '../types/simahad';
import { DEFAULT_ROOM_CAPACITY } from './mahadDormitoryCatalog.ts';

export interface FloorRoomEditInput {
  /** Id kamar lama; kosong untuk kamar baru. */
  id?: string | null;
  roomNumber: string;
}

export type FloorRoomEditResult =
  | { ok: true; added: number; renamed: number; removed: number; summary: string }
  | { ok: false; error: string };

export const MAX_ROOMS_PER_FLOOR = 60;
const ROOM_NUMBER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ./-]{0,9}$/;

export function normalizeRoomNumberInput(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Membandingkan nomor kamar tanpa membedakan huruf besar/kecil. */
function roomKey(roomNumber: string): string {
  return roomNumber.toUpperCase();
}

/** Urutan alami nomor kamar: angka dibandingkan sebagai angka (2 sebelum 10, 12 sebelum 12B). */
export function compareRoomNumbers(a: string, b: string): number {
  return a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' });
}

export function applyFloorRoomEdit(
  dataset: Pick<SimahadDataset, 'floors' | 'rooms' | 'students'> & { roomCatalogCustomized?: boolean },
  floorId: string,
  inputs: FloorRoomEditInput[],
  createRoomId: (dormitoryId: string) => string
): FloorRoomEditResult {
  const floor = dataset.floors.find((f) => f.id === floorId);
  if (!floor) return { ok: false, error: 'Lantai tidak ditemukan.' };
  if (!Array.isArray(inputs) || inputs.length === 0) {
    return { ok: false, error: 'Setiap lantai minimal memiliki satu kamar.' };
  }
  if (inputs.length > MAX_ROOMS_PER_FLOOR) {
    return { ok: false, error: `Satu lantai maksimal ${MAX_ROOMS_PER_FLOOR} kamar.` };
  }

  const floorRooms = dataset.rooms.filter((r) => r.floorId === floorId);
  const floorRoomMap = new Map(floorRooms.map((r) => [r.id, r]));

  const cleaned: { id: string | null; roomNumber: string }[] = [];
  const seenIds = new Set<string>();
  const seenNumbers = new Set<string>();
  for (const input of inputs) {
    const roomNumber = normalizeRoomNumberInput(input?.roomNumber);
    if (!roomNumber) return { ok: false, error: 'Nomor kamar tidak boleh kosong.' };
    if (!ROOM_NUMBER_PATTERN.test(roomNumber)) {
      return {
        ok: false,
        error: `Nomor kamar "${roomNumber}" tidak valid. Gunakan huruf/angka (maksimal 10 karakter), boleh memakai spasi, titik, garis miring, atau tanda hubung.`,
      };
    }
    const key = roomKey(roomNumber);
    if (seenNumbers.has(key)) return { ok: false, error: `Nomor kamar ${roomNumber} tertulis lebih dari sekali.` };
    seenNumbers.add(key);

    const id = typeof input?.id === 'string' && input.id ? input.id : null;
    if (id) {
      if (!floorRoomMap.has(id)) return { ok: false, error: 'Ada kamar yang tidak berada di lantai ini. Muat ulang halaman lalu coba lagi.' };
      if (seenIds.has(id)) return { ok: false, error: 'Ada kamar yang terkirim dua kali. Muat ulang halaman lalu coba lagi.' };
      seenIds.add(id);
    }
    cleaned.push({ id, roomNumber });
  }

  // Nomor kamar harus unik di seluruh gedung (lantai lain ikut diperiksa).
  const otherFloorNumbers = new Map(
    dataset.rooms
      .filter((r) => r.dormitoryId === floor.dormitoryId && r.floorId !== floorId)
      .map((r) => [roomKey(r.roomNumber), r])
  );
  for (const row of cleaned) {
    const clash = otherFloorNumbers.get(roomKey(row.roomNumber));
    if (clash) {
      const clashFloor = dataset.floors.find((f) => f.id === clash.floorId);
      return {
        ok: false,
        error: `Nomor kamar ${row.roomNumber} sudah dipakai di ${clashFloor?.name || 'lantai lain'} pada gedung yang sama.`,
      };
    }
  }

  const removedRooms = floorRooms.filter((r) => !seenIds.has(r.id));
  const occupiedRemoved = removedRooms.filter((r) => dataset.students.some((s) => s.roomId === r.id));
  if (occupiedRemoved.length > 0) {
    const list = occupiedRemoved.map((r) => r.roomNumber).join(', ');
    return {
      ok: false,
      error: `Kamar ${list} masih berpenghuni sehingga tidak dapat dihapus. Pindahkan penghuninya lewat Mutasi Kamar terlebih dahulu.`,
    };
  }

  let renamed = 0;
  let added = 0;
  const renamedLabels: string[] = [];
  const addedLabels: string[] = [];
  const nextFloorRooms: Room[] = cleaned.map((row) => {
    if (row.id) {
      const existing = floorRoomMap.get(row.id)!;
      if (existing.roomNumber !== row.roomNumber) {
        renamed += 1;
        renamedLabels.push(`${existing.roomNumber}→${row.roomNumber}`);
      }
      return { ...existing, roomNumber: row.roomNumber };
    }
    added += 1;
    addedLabels.push(row.roomNumber);
    return {
      id: createRoomId(floor.dormitoryId),
      dormitoryId: floor.dormitoryId,
      floorId: floor.id,
      roomNumber: row.roomNumber,
      capacity: DEFAULT_ROOM_CAPACITY,
      occupiedCount: 0,
      status: 'AKTIF',
      inventorySummary: `${DEFAULT_ROOM_CAPACITY} Dipan, ${DEFAULT_ROOM_CAPACITY} Lemari, 2 Meja Belajar, 1 Kipas Angin`,
    };
  });

  // Urutkan nomor kamar dari kecil ke besar (1, 1A, 2, …, 12, 12B) seperti tampilan semula.
  nextFloorRooms.sort((a, b) => compareRoomNumbers(a.roomNumber, b.roomNumber));

  // Ganti kamar lantai ini di posisi semula agar urutan lantai lain tidak berubah.
  const firstIndex = dataset.rooms.findIndex((r) => r.floorId === floorId);
  const others = dataset.rooms.filter((r) => r.floorId !== floorId);
  const insertAt =
    firstIndex < 0 ? others.length : dataset.rooms.slice(0, firstIndex).filter((r) => r.floorId !== floorId).length;
  dataset.rooms = [...others.slice(0, insertAt), ...nextFloorRooms, ...others.slice(insertAt)];
  dataset.roomCatalogCustomized = true;

  const parts: string[] = [];
  if (renamedLabels.length) parts.push(`ubah nomor ${renamedLabels.join(', ')}`);
  if (addedLabels.length) parts.push(`tambah ${addedLabels.join(', ')}`);
  if (removedRooms.length) parts.push(`hapus ${removedRooms.map((r) => r.roomNumber).join(', ')}`);
  const summary = `Sebaran kamar ${floor.name} diperbarui: ${parts.length ? parts.join('; ') : 'urutan kamar'}.`;

  return { ok: true, added, renamed, removed: removedRooms.length, summary };
}
